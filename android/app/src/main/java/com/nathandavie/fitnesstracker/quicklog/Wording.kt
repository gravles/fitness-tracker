package com.nathandavie.fitnesstracker.quicklog

import java.text.NumberFormat

private fun Int.grouped(): String = NumberFormat.getIntegerInstance().format(this)

/** One goal, worded the same everywhere: how far along, and what is left. */
data class Goal(val noun: String, val unit: String, val eaten: Int, val target: Int?, val limit: Boolean) {
    val amount: String get() = eaten.grouped() + unit
    val outOf: String get() = target?.let { "/ ${it.grouped()}$unit" }.orEmpty()
    val caption: String get() = when {
        target == null -> "$noun today"
        eaten < target -> "${(target - eaten).grouped()}$unit $noun left"
        // Passing the protein goal is good news, not "over"
        limit && eaten > target -> "${(eaten - target).grouped()}$unit $noun over"
        else -> "$noun goal met"
    }
    val progress: Float get() = if (target == null || target == 0) 0f else (eaten.toFloat() / target).coerceIn(0f, 1f)
    val spoken: String get() = "$amount${target?.let { " of ${it.grouped()}$unit" }.orEmpty()} $noun. $caption"
}

fun QuickLogState.calorieGoal(day: String) = Goal("kcal", "", caloriesOn(day), targetCalories, limit = true)
fun QuickLogState.proteinGoal(day: String) = Goal("protein", "g", proteinOn(day), targetProtein, limit = false)

fun Food.summary(): String = listOfNotNull("$totalCalories kcal", "${totalProtein}g protein", portion).joinToString(" · ")
fun Double.short(): String = if (this % 1.0 == 0.0) toInt().toString() else toString()
