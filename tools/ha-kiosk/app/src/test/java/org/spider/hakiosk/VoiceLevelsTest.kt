package org.spider.hakiosk

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceLevelsTest {
    private val n = 1024
    private val rate = 44_100

    private fun fftWith(hz: Int, magnitude: Int): ByteArray = ByteArray(n).also {
        val k = (hz / (rate.toFloat() / n)).toInt()
        it[2 * k] = magnitude.toByte()
    }

    @Test fun silence_is_all_zero() {
        VoiceLevels.bands(ByteArray(n), rate).forEach { assertEquals(0f, it) }
    }

    @Test fun a_tone_lights_only_its_band() {
        val l = VoiceLevels.bands(fftWith(700, 100), rate)
        assertTrue(l[2] > 0.5f)
        listOf(0, 1, 3, 4).forEach { assertEquals(0f, l[it]) }
    }

    @Test fun louder_is_higher() {
        assertTrue(VoiceLevels.bands(fftWith(1500, 120), rate)[3] > VoiceLevels.bands(fftWith(1500, 20), rate)[3])
    }
}
