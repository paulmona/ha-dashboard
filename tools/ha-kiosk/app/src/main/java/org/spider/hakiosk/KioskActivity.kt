package org.spider.hakiosk

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.MotionEvent
import android.view.WindowInsets
import android.view.WindowInsetsController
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
 * Optionally watches the front camera for motion to wake the screen (see [MotionService]).
 *
 * Five quick taps in the top-left corner open the settings.
 */
class KioskActivity : Activity() {
    private lateinit var web: WebView
    private val main = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("kiosk", MODE_PRIVATE) }
    private var cornerTaps = 0
    private var firstCornerTap = 0L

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
        if (checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) MotionService.start(this)
    }

    private val hideBars = Runnable {
        window.insetsController?.apply {
            hide(WindowInsets.Type.systemBars())
            systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onResume() {
        super.onResume()
        hideBars.run()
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
                    .apply()
                if (changed) web.loadUrl(address)
                // Restart so a new sensitivity or webhook takes effect.
                MotionService.stop(this)
                applyMotion()
            }
            .show()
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
