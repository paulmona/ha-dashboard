package org.spider.hakiosk

import java.nio.ByteBuffer
import kotlin.math.abs

enum class Sensitivity(val cellDelta: Int, val changedFraction: Float) {
    LOW(30, 0.08f), MEDIUM(20, 0.04f), HIGH(12, 0.02f)
}

/**
 * Frame-to-frame motion on the camera's brightness (Y) plane, reduced to a coarse grid of cell averages. A frame is
 * "motion" when enough cells change. The frame's overall brightness shift is removed first, so auto-exposure
 * drifting doesn't count as movement.
 */
class MotionDetector(var sensitivity: Sensitivity = Sensitivity.MEDIUM, private val cols: Int = 16, private val rows: Int = 12) {
    private var previous: IntArray? = null

    fun feed(y: ByteBuffer, width: Int, height: Int, rowStride: Int, pixelStride: Int = 1): Boolean {
        val cells = IntArray(cols * rows)
        val cellW = width / cols
        val cellH = height / rows
        val step = maxOf(1, minOf(cellW, cellH) / 4)
        for (r in 0 until rows) for (c in 0 until cols) {
            var sum = 0; var n = 0
            var py = r * cellH
            while (py < (r + 1) * cellH) {
                var px = c * cellW
                while (px < (c + 1) * cellW) {
                    sum += y.get(py * rowStride + px * pixelStride).toInt() and 0xFF
                    n++; px += step
                }
                py += step
            }
            cells[r * cols + c] = if (n == 0) 0 else sum / n
        }
        val prev = previous
        previous = cells
        if (prev == null) return false

        val shift = cells.indices.sumOf { cells[it] - prev[it] } / cells.size
        val changed = cells.indices.count { abs(cells[it] - prev[it] - shift) > sensitivity.cellDelta }
        return changed >= maxOf(1, (cells.size * sensitivity.changedFraction).toInt())
    }

    fun reset() { previous = null }
}
