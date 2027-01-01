package com.nathandavie.fitnesstracker.quicklog

import androidx.compose.ui.graphics.Color

/** The app's colors (src/app/globals.css), light and dark. */
data class Palette(
    val background: Color,
    val raised: Color,
    val border: Color,
    val text: Color,
    val muted: Color,
    val gold: Color,
    val goldTint: Color,
    val blue: Color,
    val green: Color,
    val track: Color,
    val danger: Color,
) {
    companion object {
        /** Blue that carries white text in both themes */
        val Action = Color(0xFF2A6FD6)
        val Light = Palette(
            background = Color(0xFFFFFFFF), raised = Color(0xFFEEF1F5), border = Color(0xFFD5DCE6),
            text = Color(0xFF0B1220), muted = Color(0xFF4F6175), gold = Color(0xFF8A661F), goldTint = Color(0xFFF6EDDB),
            blue = Color(0xFF2262C6), green = Color(0xFF0B7A5B), track = Color(0xFFE3E8EF), danger = Color(0xFFC01F1F),
        )
        val Dark = Palette(
            background = Color(0xFF0C1322), raised = Color(0xFF18233A), border = Color(0xFF26324A),
            text = Color(0xFFE8EDF5), muted = Color(0xFF97A5B8), gold = Color(0xFFE0B35A), goldTint = Color(0xFF2E2A22),
            blue = Color(0xFF5B9CF6), green = Color(0xFF34C69B), track = Color(0xFF1C2740), danger = Color(0xFFF87171),
        )
    }
}
