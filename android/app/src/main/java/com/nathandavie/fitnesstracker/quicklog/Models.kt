package com.nathandavie.fitnesstracker.quicklog

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import kotlin.math.roundToInt

/** A food as the server describes it. Macros are for one portion. */
data class Food(
    val name: String,
    val calories: Double,
    val protein: Double,
    val carbs: Double,
    val fat: Double,
    val quantity: Double = 1.0,
    val portion: String? = null,
    val favorite: Boolean = false,
    /** Standard drinks, when voice detected alcohol */
    val drinks: Double = 0.0,
) {
    val key: String get() = name.trim().lowercase()
    val totalCalories: Int get() = (calories * quantity).roundToInt()
    val totalProtein: Int get() = (protein * quantity).roundToInt()

    fun toJson(): JSONObject = JSONObject()
        .put("name", name).put("calories", calories).put("protein", protein)
        .put("carbs", carbs).put("fat", fat).put("quantity", quantity)
        .apply { portion?.let { put("portion_estimate", it) } }
        .put("favorite", favorite)

    companion object {
        fun fromJson(o: JSONObject) = Food(
            name = o.optString("name").ifBlank { "Food" },
            calories = o.number("calories"),
            protein = o.number("protein"),
            carbs = o.number("carbs"),
            fat = o.number("fat"),
            quantity = o.number("quantity", 1.0).takeIf { it > 0 } ?: 1.0,
            portion = o.optString("portion_estimate").takeIf { it.isNotBlank() && it != "null" },
            favorite = o.optBoolean("favorite"),
            drinks = o.number("alcohol_units"),
        )
    }
}

fun JSONObject.number(key: String, fallback: Double = 0.0): Double =
    optDouble(key, fallback).let { if (it.isNaN() || it.isInfinite() || it < 0) fallback else it }

fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

/** One change waiting to reach the server. Safe to send twice: the server knows each id. */
data class PendingOp(
    val date: String,
    val calories: Int,
    val protein: Int,
    /** The exact request body */
    val body: JSONObject,
) {
    fun toJson(): JSONObject = JSONObject().put("date", date).put("calories", calories).put("protein", protein).put("body", body)

    companion object {
        fun fromJson(o: JSONObject) = PendingOp(o.getString("date"), o.getInt("calories"), o.getInt("protein"), o.getJSONObject("body"))

        fun add(entries: List<Entry>, date: String): PendingOp {
            val items = JSONArray()
            entries.forEach { e ->
                items.put(e.food.toJson().put("id", e.id).put("logged_at", e.at).put("source", e.source).apply { remove("favorite") })
            }
            return PendingOp(
                date = date,
                calories = entries.sumOf { it.food.totalCalories },
                protein = entries.sumOf { it.food.totalProtein },
                body = JSONObject().put("date", date).put("items", items).put("drinks", entries.sumOf { it.food.drinks * it.food.quantity }),
            )
        }

        fun remove(entry: Entry, date: String) = PendingOp(
            date = date,
            calories = -entry.food.totalCalories,
            protein = -entry.food.totalProtein,
            body = JSONObject().put("date", date).put("remove", entry.id),
        )
    }
}

/** A logged food, remembered for a short while so it can be undone. */
data class Entry(val id: String, val food: Food, val date: String, val at: String, val source: String) {
    fun toJson(): JSONObject = JSONObject().put("id", id).put("food", food.toJson()).put("date", date).put("at", at).put("source", source)

    companion object {
        fun create(food: Food, source: String, now: Instant = Instant.now(), date: LocalDate = LocalDate.now()) =
            Entry(UUID.randomUUID().toString(), food, date.toString(), now.toString(), source)

        fun fromJson(o: JSONObject) = Entry(o.getString("id"), Food.fromJson(o.getJSONObject("food")), o.getString("date"), o.getString("at"), o.getString("source"))
    }
}

/** What the server last said, plus what this phone has added since. */
data class QuickLogState(
    val connected: Boolean = false,
    val revoked: Boolean = false,
    /** The day the server totals belong to */
    val date: String = "",
    val calories: Int = 0,
    val protein: Int = 0,
    val targetCalories: Int? = null,
    val targetProtein: Int? = null,
    val usuals: List<Food> = emptyList(),
    val foods: List<Food> = emptyList(),
    val pending: List<PendingOp> = emptyList(),
    val undoable: List<Entry> = emptyList(),
    /** True once the server has answered at least once */
    val loaded: Boolean = false,
    val problem: String? = null,
) {
    /** Totals for a day, counting changes still on their way. Past midnight the old numbers are not today's. */
    fun caloriesOn(day: String): Int = ((if (date == day) calories else 0) + pending.filter { it.date == day }.sumOf { it.calories }).coerceAtLeast(0)
    fun proteinOn(day: String): Int = ((if (date == day) protein else 0) + pending.filter { it.date == day }.sumOf { it.protein }).coerceAtLeast(0)

    fun undoEntry(food: Food): Entry? = undoable.lastOrNull { it.food.key == food.key }

    fun withServerDay(o: JSONObject) = copy(date = o.getString("date"), calories = o.optInt("calories"), protein = o.optInt("protein"), loaded = true)

    /**
     * While something can still be undone the usuals keep their places: if they
     * moved, a tap meant for Undo would land on, and log, a different food.
     */
    fun refreshed(o: JSONObject): QuickLogState = withServerState(o).let { if (undoable.isEmpty()) it else it.copy(usuals = usuals) }

    /** End of the undo window: what was logged leaves the usuals, even before the server says so. */
    fun undoExpired(cutoff: Instant): QuickLogState {
        val (open, expired) = undoable.partition { Instant.parse(it.at) > cutoff }
        val gone = expired.map { it.food.key }.toSet()
        return copy(undoable = open, usuals = usuals.filter { it.key !in gone })
    }

    fun withServerState(o: JSONObject) = withServerDay(o).copy(
        targetCalories = o.optInt("target_calories").takeIf { it > 0 },
        targetProtein = o.optInt("target_protein").takeIf { it > 0 },
        usuals = o.optJSONArray("usuals").objects().map(Food::fromJson),
        foods = o.optJSONArray("foods").objects().map(Food::fromJson),
    )

    fun toJson(): JSONObject = JSONObject()
        .put("connected", connected).put("revoked", revoked).put("loaded", loaded).put("problem", problem)
        .put("date", date).put("calories", calories).put("protein", protein)
        .put("target_calories", targetCalories ?: 0).put("target_protein", targetProtein ?: 0)
        .put("usuals", JSONArray(usuals.map { it.toJson() }))
        .put("foods", JSONArray(foods.map { it.toJson() }))
        .put("pending", JSONArray(pending.map { it.toJson() }))
        .put("undoable", JSONArray(undoable.map { it.toJson() }))

    companion object {
        fun fromJson(o: JSONObject) = QuickLogState(
            connected = o.optBoolean("connected"),
            revoked = o.optBoolean("revoked"),
            pending = o.optJSONArray("pending").objects().map(PendingOp::fromJson),
            undoable = o.optJSONArray("undoable").objects().map(Entry::fromJson),
            problem = o.optString("problem").takeIf { it.isNotBlank() && it != "null" },
        ).withServerState(o).copy(loaded = o.optBoolean("loaded"))
    }
}
