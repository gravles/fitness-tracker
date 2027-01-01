package com.nathandavie.fitnesstracker.quicklog

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Everything the widget remembers. The device key is encrypted and created on
 * this phone; only its hash is ever sent anywhere. Both files are excluded from
 * backups (res/xml), since the key cannot be decrypted on another phone.
 */
class QuickLogStore private constructor(private val context: Context) {

    private val prefs = context.getSharedPreferences("quick_log", Context.MODE_PRIVATE)
    private val secure: SharedPreferences by lazy { openSecure() }

    private val _state = MutableStateFlow(read())
    val state: StateFlow<QuickLogState> = _state

    val apiKey: String? get() = secure.getString("api_key", null)
    val userId: String? get() = prefs.getString("user_id", null)

    private fun read(): QuickLogState = try {
        prefs.getString("state", null)?.let { QuickLogState.fromJson(JSONObject(it)) } ?: QuickLogState()
    } catch (e: Exception) {
        Log.w(TAG, "Unreadable widget state, starting over", e)
        QuickLogState()
    }

    @Synchronized
    fun update(change: (QuickLogState) -> QuickLogState): QuickLogState {
        val next = change(_state.value)
        // commit, not apply: a widget tap's process can be killed right after
        prefs.edit().putString("state", next.toJson().toString()).commit()
        _state.value = next
        return next
    }

    /** A new key, unused until the server accepts its hash. */
    fun prepareKey(): String {
        val key = "ftk_" + ByteArray(20).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
        secure.edit().putString("pending_key", key).commit()
        return MessageDigest.getInstance("SHA-256").digest(key.toByteArray()).joinToString("") { "%02x".format(it) }
    }

    /** Another account starts empty: one person's unsent food must never reach someone else's log. */
    fun activateKey(newUserId: String) {
        val key = secure.getString("pending_key", null) ?: throw IllegalStateException("No key was prepared")
        secure.edit().putString("api_key", key).remove("pending_key").commit()
        val sameUser = userId == newUserId
        prefs.edit().putString("user_id", newUserId).commit()
        update { (if (sameUser) it else QuickLogState()).copy(connected = true, revoked = false) }
    }

    /** The server no longer accepts the key. Unsent food stays, in case the same account reconnects. */
    fun markRevoked() {
        secure.edit().remove("api_key").commit()
        update { QuickLogState(revoked = true, pending = it.pending) }
    }

    fun clear() {
        secure.edit().clear().commit()
        prefs.edit().remove("user_id").commit()
        update { QuickLogState() }
    }

    private fun openSecure(): SharedPreferences = try {
        createSecure()
    } catch (e: Exception) {
        // The system keystore can lose its key (restore, some updates). Reconnecting makes a new one.
        Log.w(TAG, "Widget key unreadable, needs reconnecting", e)
        context.deleteSharedPreferences(SECURE_FILE)
        createSecure()
    }

    private fun createSecure() = EncryptedSharedPreferences.create(
        context,
        SECURE_FILE,
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    companion object {
        const val TAG = "QuickLog"
        private const val SECURE_FILE = "quick_log_key"

        @Volatile private var instance: QuickLogStore? = null
        fun get(context: Context): QuickLogStore = instance ?: synchronized(this) {
            instance ?: QuickLogStore(context.applicationContext).also { instance = it }
        }
    }
}
