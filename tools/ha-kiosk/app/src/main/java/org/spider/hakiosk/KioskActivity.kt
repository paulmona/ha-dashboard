package org.spider.hakiosk

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.text.InputType
import android.view.MotionEvent
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.TextView

/**
 * Shows one dashboard URL full screen and keeps it that way: whenever Android brings the status or navigation bar
 * back (screen wake, a notification, a swipe), they're hidden again. A web page can't do that by itself, because
 * browsers only allow full screen in response to a tap.
 *
 * Optionally watches the front camera for motion to wake the screen (see [MotionService]), and lets the dashboard
 * wake the screen for a voice request and turn it off once the reply is done (see [Voice]).
 *
 * Five quick taps in the top-left corner open the settings.
 */
class KioskActivity : Activity() {
    private lateinit var web: WebView
    private val main = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("kiosk", MODE_PRIVATE) }
    private var cornerTaps = 0
    private var firstCornerTap = 0L
    private var lastTouch = 0L
    private val power by lazy { getSystemService(PowerManager::class.java) }
    private val policy by lazy { getSystemService(DevicePolicyManager::class.java) }
    private val admin by lazy { ComponentName(this, ScreenAdmin::class.java) }
    private val audio by lazy { getSystemService(AudioManager::class.java) }
    private var voiceLock: PowerManager.WakeLock? = null
    private var voiceWokeAt = 0L
    private var sleepAskedAt = 0L
    private var silentSince = 0L
    private val levels = VoiceLevels { l -> main.post { pushLevels(l) } }
    private var levelsSilent = true

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setDecorFitsSystemWindows(false)

        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            setBackgroundColor(0xFF0B1622.toInt())
            webViewClient = KioskClient()
            addJavascriptInterface(Voice(), "HaKiosk")
        }
        setContentView(web)

        // Bars can come back without this activity losing focus (e.g. the screen waking), so watch the insets too.
        window.decorView.setOnApplyWindowInsetsListener { v, insets ->
            if (insets.isVisible(WindowInsets.Type.statusBars()) || insets.isVisible(WindowInsets.Type.navigationBars())) {
                main.removeCallbacks(hideBars)
                main.postDelayed(hideBars, 1500)
            }
            v.onApplyWindowInsets(insets)
        }

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else prefs.getString("url", null)?.let(web::loadUrl) ?: openSettings()
        applyMotion()
    }

    private fun applyMotion() {
        if (!prefs.getBoolean("motion", false)) return run { MotionService.stop(this) }
        val needed = listOf(android.Manifest.permission.CAMERA, android.Manifest.permission.POST_NOTIFICATIONS)
            .filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (needed.isEmpty()) MotionService.start(this) else requestPermissions(needed.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode == LEVELS_REQUEST) return applyLevels()
        if (checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) MotionService.start(this)
    }

    // The dashboard's speaking bars follow the tablet's sound output while the screen is on.
    private fun applyLevels() {
        if (!prefs.getBoolean("levels", false)) return levels.stop()
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
            return requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), LEVELS_REQUEST)
        levels.start()
    }

    // Only send while there's sound, plus the one silent reading that drops the bars.
    private fun pushLevels(l: FloatArray) {
        val silent = l.all { it < 0.02f }
        if (silent && levelsSilent) return
        levelsSilent = silent
        web.evaluateJavascript("window.haKioskLevels && window.haKioskLevels([${l.joinToString(",") { "%.2f".format(it) }}])", null)
    }

    /**
     * Called by the dashboard as its voice assistant starts listening and once it has finished answering. Wakes the
     * screen for the request and turns it off afterwards, unless someone was using the screen by hand. Needs the
     * "voice" setting; turning the screen off also needs [ScreenAdmin] to be enabled.
     */
    private inner class Voice {
        @JavascriptInterface fun wake() { main.post(::voiceWake) }
        @JavascriptInterface fun sleep() { main.post(::voiceSleep) }
    }

    @Suppress("DEPRECATION") // Turning the screen on has no non-deprecated API outside an activity's own window.
    private fun voiceWake() {
        if (!prefs.getBoolean("voice", false)) return
        // A follow-up question after the reply: keep the screen on, and keep the first wake for the touch check.
        main.removeCallbacks(sleepWhenSilent)
        if (voiceWokeAt == 0L) voiceWokeAt = System.currentTimeMillis()
        voiceLock?.takeIf { it.isHeld }?.release()
        voiceLock = power.newWakeLock(
            PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
            "hakiosk:voice"
        ).apply { acquire(VOICE_MAX_MS) }
    }

    // HA calls the request done when the reply is sent, but the voice app is often still speaking it.
    private fun voiceSleep() {
        if (!prefs.getBoolean("voice", false)) return
        sleepAskedAt = System.currentTimeMillis()
        silentSince = 0
        main.removeCallbacks(sleepWhenSilent)
        sleepWhenSilent.run()
    }

    // Wait until nothing on the tablet has been playing for a few seconds. isMusicActive alone misses the reply:
    // voice apps play it as "assistant" audio, which Android keeps on a stream of its own. Other apps' players are
    // only listed here while they're actually playing.
    private val sleepWhenSilent: Runnable = Runnable {
        val now = System.currentTimeMillis()
        val playing = audio.isMusicActive || audio.activePlaybackConfigurations.isNotEmpty()
        if (playing) silentSince = 0 else if (silentSince == 0L) silentSince = now
        val done = silentSince != 0L && now - silentSince >= AFTER_REPLY_MS
        if (done || now - sleepAskedAt > REPLY_MAX_MS) finishSleep() else main.postDelayed(sleepWhenSilent, 250)
    }

    private fun finishSleep() {
        voiceLock?.takeIf { it.isHeld }?.release()
        voiceLock = null
        // If the wake never reached the page (screen off), count from now.
        val woke = voiceWokeAt.takeIf { it != 0L } ?: sleepAskedAt
        voiceWokeAt = 0
        if (lastTouch > woke - TOUCH_KEEPS_MS || !policy.isAdminActive(admin)) return
        MotionService.quietUntil = System.currentTimeMillis() + MotionService.QUIET_MS
        policy.lockNow()
    }

    private val hideBars = Runnable {
        window.insetsController?.apply {
            hide(WindowInsets.Type.systemBars())
            systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onResume() {
        super.onResume()
        if (prefs.getBoolean("levels", false) &&
            checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) levels.start()
        hideBars.run()
    }

    override fun onPause() {
        levels.stop()
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideBars.run()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Activity.onBackPressed is the simplest hook for a single-WebView app")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack()
        // Otherwise stay put: as the home app there's nothing to go back to.
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) {
            lastTouch = System.currentTimeMillis()
            val corner = 96 * resources.displayMetrics.density
            if (ev.x < corner && ev.y < corner) {
                val now = System.currentTimeMillis()
                if (now - firstCornerTap > 3000) { firstCornerTap = now; cornerTaps = 0 }
                if (++cornerTaps >= 5) { cornerTaps = 0; openSettings() }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    private fun openSettings() {
        val pad = (20 * resources.displayMetrics.density).toInt()
        val url = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            hint = "https://<your HA>/local/music/index.html"
            setText(prefs.getString("url", ""))
        }
        val motion = CheckBox(this).apply {
            text = "Wake the screen on motion (front camera)"
            isChecked = prefs.getBoolean("motion", false)
        }
        val current = prefs.getString("sensitivity", Sensitivity.MEDIUM.name)
        val sensitivity = RadioGroup(this).apply {
            orientation = RadioGroup.HORIZONTAL
            Sensitivity.entries.forEach { s ->
                addView(RadioButton(context).apply {
                    id = s.ordinal + 1
                    text = s.name.lowercase().replaceFirstChar(Char::uppercase)
                    isChecked = s.name == current
                })
            }
        }
        val voice = CheckBox(this).apply {
            text = "Wake for the voice assistant, sleep after its reply"
            isChecked = prefs.getBoolean("voice", false)
        }
        val voiceLevels = CheckBox(this).apply {
            text = "Move the speaking bars with the assistant's voice (asks for the microphone)"
            isChecked = prefs.getBoolean("levels", false)
        }
        val webhook = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            hint = "Optional: https://<your HA>/api/webhook/<id>"
            setText(prefs.getString("webhook", ""))
        }
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, 0)
            addView(TextView(context).apply { text = "Dashboard address" })
            addView(url)
            addView(motion)
            addView(TextView(context).apply { text = "Motion sensitivity" })
            addView(sensitivity)
            addView(voice)
            addView(voiceLevels)
            addView(TextView(context).apply { text = "Report motion to Home Assistant" })
            addView(webhook)
        }
        AlertDialog.Builder(this)
            .setTitle("HA Kiosk")
            .setView(form)
            .setCancelable(prefs.contains("url"))
            .setPositiveButton("Save") { _, _ ->
                val address = url.text.toString().trim()
                if (address.isEmpty()) return@setPositiveButton openSettings()
                val changed = address != prefs.getString("url", null)
                prefs.edit()
                    .putString("url", address)
                    .putBoolean("motion", motion.isChecked)
                    .putString("sensitivity", Sensitivity.entries[maxOf(0, sensitivity.checkedRadioButtonId - 1)].name)
                    .putString("webhook", webhook.text.toString().trim())
                    .putBoolean("voice", voice.isChecked)
                    .putBoolean("levels", voiceLevels.isChecked)
                    .apply()
                applyVoice()
                applyLevels()
                if (changed) web.loadUrl(address)
                // Restart so a new sensitivity or webhook takes effect.
                MotionService.stop(this)
                applyMotion()
            }
            .show()
    }

    // Turning the screen off needs the device admin; ask for it when the option is turned on, and give it up when
    // it's turned off (Android won't uninstall an app while it's an active admin).
    private fun applyVoice() {
        val on = prefs.getBoolean("voice", false)
        if (on && !policy.isAdminActive(admin)) startActivity(Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin)
            .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, getString(R.string.admin_description)))
        if (!on && policy.isAdminActive(admin)) policy.removeActiveAdmin(admin)
    }

    companion object {
        /** The longest a voice request keeps the screen on, in case the dashboard never says it's done. */
        private const val VOICE_MAX_MS = 5 * 60_000L
        /** A touch this long before the request, or during it, means someone is using the screen: leave it on. */
        private const val TOUCH_KEEPS_MS = 30_000L
        /** How long after the reply stops playing the screen stays on. */
        private const val AFTER_REPLY_MS = 3_000L
        /** Give up waiting for the reply to finish after this long, and sleep anyway. */
        private const val REPLY_MAX_MS = 2 * 60_000L
        private const val LEVELS_REQUEST = 2
    }

    private inner class KioskClient : WebViewClient() {
        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            // Wi-Fi or HA not up yet (e.g. just after boot): keep retrying the page rather than showing an error.
            if (request.isForMainFrame) main.postDelayed({ view.reload() }, 10_000)
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }
}
