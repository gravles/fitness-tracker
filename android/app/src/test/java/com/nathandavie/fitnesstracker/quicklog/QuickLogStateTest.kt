package com.nathandavie.fitnesstracker.quicklog

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class QuickLogStateTest {
    private val day = "2027-01-04"
    private val shake = Food("Whey Shake", 250.0, 48.0, 5.0, 3.0, quantity = 2.0)
    private fun entry(food: Food = shake) = Entry("id-1", food, day, "2027-01-04T12:00:00Z", "manual")
    private val server = QuickLogState(connected = true, date = day, calories = 600, protein = 50, targetCalories = 2300, targetProtein = 180)

    @Test fun `counts food that is still on its way`() {
        val s = server.copy(pending = listOf(PendingOp.add(listOf(entry()), day)))
        assertEquals(1100, s.caloriesOn(day))
        assertEquals(146, s.proteinOn(day))
        assertEquals(600, s.copy(pending = s.pending + PendingOp.remove(entry(), day)).caloriesOn(day))
    }

    @Test fun `a new day starts at zero, keeping what was logged after midnight`() {
        assertEquals(0, server.caloriesOn("2027-01-05"))
        val late = server.copy(pending = listOf(PendingOp.add(listOf(entry().copy(date = "2027-01-05")), "2027-01-05")))
        assertEquals(500, late.caloriesOn("2027-01-05"))
        assertEquals(600, late.caloriesOn(day))
    }

    @Test fun `survives being stored`() {
        val s = server.copy(loaded = true, usuals = listOf(shake.copy(portion = "1 scoop")), pending = listOf(PendingOp.add(listOf(entry()), day)), undoable = listOf(entry()), problem = "x")
        val back = QuickLogState.fromJson(JSONObject(s.toJson().toString()))
        assertEquals(s.copy(pending = emptyList()), back.copy(pending = emptyList()))
        assertEquals(s.pending[0].body.toString(), back.pending[0].body.toString())
    }

    @Test fun `sends what the server expects`() {
        val body = PendingOp.add(listOf(entry(shake.copy(name = "Beer", drinks = 1.0, quantity = 2.0))), day).body
        assertEquals(2.0, body.getDouble("drinks"), 0.0)
        val item = body.getJSONArray("items").getJSONObject(0)
        assertEquals("id-1", item.getString("id"))
        assertEquals("2027-01-04T12:00:00Z", item.getString("logged_at"))
        assertEquals("id-1", PendingOp.remove(entry(), day).body.getString("remove"))
    }

    @Test fun `finds the entry an undo button belongs to`() {
        val s = server.copy(undoable = listOf(entry()))
        assertEquals("id-1", s.undoEntry(shake.copy(name = " whey shake "))?.id)
        assertNull(s.undoEntry(shake.copy(name = "Eggs")))
    }

    @Test fun `buttons stay put while undo is offered`() {
        val eggs = Food("Eggs", 143.0, 12.0, 1.0, 10.0)
        val fresh = server.copy(usuals = listOf(eggs)).toJson()
        val s = server.copy(usuals = listOf(shake, eggs), undoable = listOf(entry()))
        assertEquals(listOf(shake, eggs), s.refreshed(fresh).usuals)
        val logged = java.time.Instant.parse(entry().at)
        assertEquals(s, s.undoExpired(logged.minusSeconds(1)))
        val later = s.undoExpired(logged)
        assertEquals(listOf(eggs), later.usuals)
        assertTrue(later.undoable.isEmpty())
    }

    @Test fun `words goals`() {
        assertEquals("1,700 kcal left", server.calorieGoal(day).caption)
        assertEquals("100 kcal over", server.copy(calories = 2400).calorieGoal(day).caption)
        assertEquals("protein goal met", server.copy(protein = 200).proteinGoal(day).caption)
        assertEquals("kcal today", server.copy(targetCalories = null).calorieGoal(day).caption)
    }

    @Test fun `reads products from one consistent basis`() {
        fun product(nutriments: String) = QuickLogApi.parseProduct(JSONObject("""{"status":1,"product":{"product_name":"Bar","serving_size":"40 g","nutriments":{$nutriments}}}"""))
        val serving = product(""""energy-kcal_serving":160,"proteins_serving":8,"energy-kcal_100g":400,"proteins_100g":20,"fat_100g":9""")!!
        assertEquals(listOf(160.0, 8.0, 0.0), listOf(serving.calories, serving.protein, serving.fat))
        assertEquals("40 g", serving.portion)
        assertEquals("100g", product(""""energy-kcal_100g":400,"proteins_100g":20""")!!.portion)
        assertNull(product(""""proteins_100g":20"""))
        assertNull(QuickLogApi.parseProduct(JSONObject("""{"status":0}""")))
    }

    @Test fun `ignores nonsense numbers`() {
        val f = Food.fromJson(JSONObject("""{"name":"X","calories":-5,"protein":"abc","quantity":0}"""))
        assertEquals(0.0, f.calories, 0.0)
        assertEquals(0.0, f.protein, 0.0)
        assertTrue(f.quantity == 1.0)
    }
}
