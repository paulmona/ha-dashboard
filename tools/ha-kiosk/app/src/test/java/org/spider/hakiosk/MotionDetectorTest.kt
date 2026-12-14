package org.spider.hakiosk

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer

class MotionDetectorTest {
    private val w = 160
    private val h = 120

    private fun frame(fill: Int, box: Pair<Int, Int>? = null, boxFill: Int = 0): ByteBuffer {
        val b = ByteArray(w * h) { fill.toByte() }
        box?.let { (x0, y0) -> for (y in y0 until y0 + 30) for (x in x0 until x0 + 30) b[y * w + x] = boxFill.toByte() }
        return ByteBuffer.wrap(b)
    }

    @Test fun still_scene_is_not_motion() {
        val d = MotionDetector()
        assertFalse(d.feed(frame(100), w, h, w))
        assertFalse(d.feed(frame(100), w, h, w))
    }

    @Test fun something_appearing_is_motion() {
        val d = MotionDetector()
        d.feed(frame(100), w, h, w)
        assertTrue(d.feed(frame(100, 40 to 40, 200), w, h, w))
    }

    @Test fun exposure_drift_is_not_motion() {
        val d = MotionDetector()
        d.feed(frame(100), w, h, w)
        assertFalse(d.feed(frame(125), w, h, w))
    }

    @Test fun low_sensitivity_ignores_a_small_change() {
        val d = MotionDetector(Sensitivity.LOW)
        d.feed(frame(100), w, h, w)
        assertFalse(d.feed(frame(100, 40 to 40, 115), w, h, w))
    }
}
