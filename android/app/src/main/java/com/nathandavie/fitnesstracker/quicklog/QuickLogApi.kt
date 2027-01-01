package com.nathandavie.fitnesstracker.quicklog

import com.nathandavie.fitnesstracker.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class KeyRejected : Exception("This device is no longer connected")

/** The server understood and said no: sending it again would not help. */
class RequestRefused(message: String) : Exception(message)

object QuickLogApi {
    private val http = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()
    private val json = "application/json".toMediaType()

    suspend fun state(key: String, date: String): JSONObject =
        send(key, Request.Builder().url("${BuildConfig.BASE_URL}/api/quick-log?date=$date"))

    suspend fun post(key: String, body: JSONObject): JSONObject =
        send(key, Request.Builder().url("${BuildConfig.BASE_URL}/api/quick-log").post(body.toString().toRequestBody(json)))

    suspend fun parse(key: String, text: String): JSONObject =
        send(key, Request.Builder().url("${BuildConfig.BASE_URL}/api/ai/process-intent").post(JSONObject().put("transcript", text).toString().toRequestBody(json)))

    suspend fun revoke(key: String): JSONObject =
        send(key, Request.Builder().url("${BuildConfig.BASE_URL}/api/quick-log/key").delete())

    /** Open Food Facts, the same source as the app's own scanner. Null when the product is unknown. */
    suspend fun lookUpBarcode(code: String): Food? = withContext(Dispatchers.IO) {
        val url = "https://world.openfoodfacts.org/api/v2/product/".toHttpUrl().newBuilder()
            .addPathSegment("$code.json").addQueryParameter("fields", "product_name,product_name_en,serving_size,nutriments").build()
        http.newCall(Request.Builder().url(url).header("User-Agent", "Kinetic (Android)").build()).execute().use { res ->
            if (res.code == 404) return@withContext null
            if (!res.isSuccessful) throw IOException("Product lookup failed (${res.code})")
            parseProduct(JSONObject(res.body?.string().orEmpty()))
        }
    }

    fun parseProduct(body: JSONObject): Food? {
        val product = body.optJSONObject("product")?.takeIf { body.optInt("status") == 1 } ?: return null
        val n = product.optJSONObject("nutriments") ?: JSONObject()
        // All from the same basis: mixing per-serving and per-100g would be wrong
        val perServing = n.has("energy-kcal_serving")
        val basis = if (perServing) "serving" else "100g"
        if (!n.has("energy-kcal_$basis")) return null
        fun value(name: String) = Math.round(n.number("${name}_$basis") * 10) / 10.0
        return Food(
            name = product.optString("product_name").ifBlank { product.optString("product_name_en") }.ifBlank { "Scanned product" },
            calories = Math.round(n.number("energy-kcal_$basis")).toDouble(),
            protein = value("proteins"),
            carbs = value("carbohydrates"),
            fat = value("fat"),
            portion = if (perServing) product.optString("serving_size").ifBlank { "1 serving" } else "100g",
        )
    }

    private suspend fun send(key: String, request: Request.Builder): JSONObject = withContext(Dispatchers.IO) {
        http.newCall(request.header("Authorization", "Bearer $key").build()).execute().use { res ->
            val text = res.body?.string().orEmpty()
            when {
                res.isSuccessful -> try { JSONObject(text) } catch (e: Exception) { throw IOException("Unexpected answer", e) }
                res.code == 401 -> throw KeyRejected()
                // Busy or broken server, or a captive portal: worth trying again later
                res.code >= 500 || res.code == 408 || res.code == 429 -> throw IOException("Server error ${res.code}")
                else -> throw RequestRefused(runCatching { JSONObject(text).optString("error") }.getOrNull() ?: "Error ${res.code}")
            }
        }
    }
}
