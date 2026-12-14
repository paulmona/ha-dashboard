package org.spider.hakiosk

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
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
import android.widget.EditText

/**
 * Shows one dashboard URL full screen and keeps it that way: whenever Android brings the status or navigation bar
 * back (screen wake, a notification, a swipe), they're hidden again. A web page can't do that by itself, because
 * browsers only allow full screen in response to a tap.
 *
 * Five quick taps in the top-left corner change the URL.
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
        else prefs.getString("url", null)?.let(web::loadUrl) ?: askForUrl()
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
                if (++cornerTaps >= 5) { cornerTaps = 0; askForUrl() }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    private fun askForUrl() {
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            hint = "https://homeassistant.local:8123/local/music/index.html"
            setText(prefs.getString("url", ""))
        }
        AlertDialog.Builder(this)
            .setTitle("Dashboard address")
            .setView(input)
            .setCancelable(prefs.contains("url"))
            .setPositiveButton("Open") { _, _ ->
                val url = input.text.toString().trim()
                if (url.isNotEmpty()) {
                    prefs.edit().putString("url", url).apply()
                    web.loadUrl(url)
                } else askForUrl()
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
