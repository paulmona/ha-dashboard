package org.spider.hakiosk

import android.media.audiofx.Visualizer
import android.util.Log
import kotlin.math.hypot
import kotlin.math.log10

/**
 * Reads how loud the tablet's own sound output is, in five bands across the range of a speaking voice, so the
 * dashboard can move its bars with the assistant's speech. Uses Android's visualizer on the whole output mix:
 * nothing is recorded, but Android still requires the microphone permission for it.
 */
class VoiceLevels(private val onLevels: (FloatArray) -> Unit) {
    private var visualizer: Visualizer? = null
    private val shown = FloatArray(BANDS.size)

    fun start() {
        if (visualizer != null) return
        visualizer = runCatching {
            Visualizer(0).apply {
                captureSize = Visualizer.getCaptureSizeRange()[1].coerceAtMost(1024)
                val rate = samplingRate / 1000
                setDataCaptureListener(object : Visualizer.OnDataCaptureListener {
                    override fun onWaveFormDataCapture(v: Visualizer, waveform: ByteArray, samplingRate: Int) {}
                    override fun onFftDataCapture(v: Visualizer, fft: ByteArray, samplingRate: Int) {
                        val now = bands(fft, rate)
                        // Rise at once, fall gently, so the bars look like speech rather than flicker.
                        for (i in shown.indices) shown[i] = maxOf(now[i], shown[i] * 0.7f)
                        onLevels(shown.copyOf())
                    }
                }, Visualizer.getMaxCaptureRate(), false, true)
                enabled = true
            }
        }.onFailure { Log.w(TAG, "Visualizer unavailable: $it") }.getOrNull()
    }

    fun stop() {
        visualizer?.run { runCatching { enabled = false }; release() }
        visualizer = null
        shown.fill(0f)
    }

    companion object {
        private const val TAG = "HaKioskLevels"
        /** Band edges in Hz: roughly an octave each, over where a voice has its energy. */
        val BANDS = listOf(120 to 250, 250 to 500, 500 to 1000, 1000 to 2000, 2000 to 4000)
        private const val FLOOR_DB = 12f
        private const val RANGE_DB = 30f

        /** The loudest bin in each band of an FFT from [Visualizer], scaled to 0..1. */
        fun bands(fft: ByteArray, samplingRateHz: Int): FloatArray {
            val n = fft.size
            val binHz = samplingRateHz.toFloat() / n
            return FloatArray(BANDS.size) { b ->
                val (lo, hi) = BANDS[b]
                var peak = 0.0
                var k = maxOf(1, (lo / binHz).toInt())
                while (k < n / 2 && k * binHz < hi) {
                    peak = maxOf(peak, hypot(fft[2 * k].toDouble(), fft[2 * k + 1].toDouble()))
                    k++
                }
                ((20 * log10(peak + 1) - FLOOR_DB) / RANGE_DB).toFloat().coerceIn(0f, 1f)
            }
        }
    }
}
