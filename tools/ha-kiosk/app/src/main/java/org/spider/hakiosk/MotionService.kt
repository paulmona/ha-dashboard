package org.spider.hakiosk

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.params.OutputConfiguration
import android.hardware.camera2.params.SessionConfiguration
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import android.util.Range
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executor

/**
 * Watches the front camera for motion while the kiosk is enabled for it, screen on or off. On motion it turns the
 * screen on and, if a Home Assistant webhook is set, posts to it. Frames are analysed in memory and never kept.
 *
 * Android only lets an app use the camera with the screen off from a foreground service started while the app is
 * visible, which is why this is a service with a permanent notification.
 */
class MotionService : Service() {
    private val thread = HandlerThread("motion").apply { start() }
    private val handler = Handler(thread.looper)
    private val executor = Executor { handler.post(it) }
    private val detector = MotionDetector()
    private val prefs by lazy { getSharedPreferences("kiosk", MODE_PRIVATE) }
    private val power by lazy { getSystemService(PowerManager::class.java) }
    private val cpu by lazy { power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "hakiosk:motion") }

    private var camera: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var reader: ImageReader? = null
    private var lastFrame = 0L
    private var lastMotion = 0L
    private var lastReport = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA)
        detector.sensitivity = runCatching { Sensitivity.valueOf(prefs.getString("sensitivity", "MEDIUM")!!) }
            .getOrDefault(Sensitivity.MEDIUM)
        if (!cpu.isHeld) cpu.acquire()
        handler.post { if (camera == null) open() }
        return START_STICKY
    }

    override fun onDestroy() {
        handler.post { close() }
        thread.quitSafely()
        if (cpu.isHeld) cpu.release()
        super.onDestroy()
    }

    private fun notification(): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("motion", "Motion detection", NotificationManager.IMPORTANCE_MIN))
        return Notification.Builder(this, "motion")
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("Watching for motion")
            .setContentText("The front camera wakes the screen. Nothing is recorded.")
            .setOngoing(true)
            .build()
    }

    @SuppressLint("MissingPermission") // The activity only starts this service once the camera is granted.
    private fun open() {
        val cm = getSystemService(CameraManager::class.java)
        val id = cm.cameraIdList.firstOrNull {
            cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
        } ?: cm.cameraIdList.firstOrNull() ?: return run { Log.w(TAG, "No camera") }
        val chars = cm.getCameraCharacteristics(id)
        val size = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)!!
            .getOutputSizes(ImageFormat.YUV_420_888)
            .filter { it.width >= 160 && it.height >= 120 }
            .minByOrNull { it.width * it.height } ?: return run { Log.w(TAG, "No usable size") }
        // The slowest frame rate the camera offers: a few frames a second is plenty and keeps it cool.
        val fps = chars.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)?.minByOrNull { it.upper }

        val r = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 2)
        r.setOnImageAvailableListener({ onFrame(it) }, handler)
        reader = r

        cm.openCamera(id, executor, object : CameraDevice.StateCallback() {
            override fun onOpened(device: CameraDevice) {
                camera = device
                val request = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                    addTarget(r.surface)
                    fps?.let { set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, Range(it.lower, it.upper)) }
                }.build()
                device.createCaptureSession(SessionConfiguration(SessionConfiguration.SESSION_REGULAR,
                    listOf(OutputConfiguration(r.surface)), executor, object : CameraCaptureSession.StateCallback() {
                        override fun onConfigured(s: CameraCaptureSession) {
                            session = s
                            s.setRepeatingRequest(request, null, handler)
                        }
                        override fun onConfigureFailed(s: CameraCaptureSession) = retry("session failed")
                    }))
            }
            override fun onDisconnected(device: CameraDevice) = retry("disconnected")
            override fun onError(device: CameraDevice, error: Int) = retry("error $error")
        })
    }

    // Another app (e.g. a video call) can take the camera; try again until it's free.
    private fun retry(why: String) {
        Log.w(TAG, "Camera $why, retrying")
        close()
        handler.postDelayed({ if (camera == null) open() }, 10_000)
    }

    private fun close() {
        runCatching { session?.close() }
        runCatching { camera?.close() }
        runCatching { reader?.close() }
        session = null; camera = null; reader = null
        detector.reset()
    }

    private fun onFrame(r: ImageReader) {
        val image = r.acquireLatestImage() ?: return
        image.use {
            val now = System.currentTimeMillis()
            if (now - lastFrame < 250) return
            lastFrame = now
            val y = it.planes[0]
            if (detector.feed(y.buffer, it.width, it.height, y.rowStride, y.pixelStride)) onMotion(now)
        }
    }

    @Suppress("DEPRECATION") // Turning the screen on from a service has no non-deprecated API.
    private fun onMotion(now: Long) {
        if (now - lastMotion < 1000) return
        lastMotion = now
        // Just after a voice reply put the screen to sleep, motion doesn't wake it until the room has been still
        // for a while; otherwise whoever just spoke would wake it straight back up.
        if (now < quietUntil) quietUntil = now + QUIET_MS
        else power.newWakeLock(
            PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
            "hakiosk:wake"
        ).acquire(1000)

        val hook = prefs.getString("webhook", "")?.trim().orEmpty()
        if (hook.isNotEmpty() && now - lastReport > 5000) {
            lastReport = now
            Thread { post(hook) }.start()
        }
    }

    private fun post(url: String) = runCatching {
        (URL(url).openConnection() as HttpURLConnection).run {
            requestMethod = "POST"
            connectTimeout = 5000; readTimeout = 5000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            outputStream.use { it.write("""{"motion":true}""".toByteArray()) }
            responseCode.also { disconnect() }
        }
    }.onFailure { Log.w(TAG, "Webhook failed: $it") }

    companion object {
        private const val TAG = "HaKioskMotion"
        const val QUIET_MS = 10_000L
        @Volatile var quietUntil = 0L
        fun start(ctx: Context) = ctx.startForegroundService(Intent(ctx, MotionService::class.java))
        fun stop(ctx: Context) = ctx.stopService(Intent(ctx, MotionService::class.java))
    }
}
