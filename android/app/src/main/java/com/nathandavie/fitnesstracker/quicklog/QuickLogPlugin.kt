package com.nathandavie.fitnesstracker.quicklog

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import androidx.glance.appwidget.updateAll
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** What the web app may ask of the widget. Counterpart: src/lib/quick-log-widget.ts. Never returns the key itself. */
@CapacitorPlugin(name = "QuickLog")
class QuickLogPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val store get() = QuickLogStore.get(context)
    private val manager get() = AppWidgetManager.getInstance(context)
    private val receiver get() = ComponentName(context, QuickLogWidgetReceiver::class.java)

    override fun handleOnDestroy() = scope.cancel()

    private fun run(call: PluginCall, work: suspend () -> JSObject?) {
        scope.launch {
            try { call.resolve(work() ?: JSObject()) } catch (e: Exception) { call.reject(e.message ?: "Widget error", e) }
        }
    }

    @PluginMethod
    fun status(call: PluginCall) = run(call) {
        val state = store.state.value
        JSObject()
            .put("placed", manager?.getAppWidgetIds(receiver)?.size ?: 0)
            .put("connectedUser", if (state.connected) store.userId else JSObject.NULL)
            .put("revoked", state.revoked)
            .put("canPin", manager?.isRequestPinAppWidgetSupported == true)
    }

    @PluginMethod
    fun prepareKey(call: PluginCall) = run(call) {
        JSObject().put("keyHash", store.prepareKey()).put("deviceName", "Widget on ${Build.MODEL}".take(60))
    }

    @PluginMethod
    fun activateKey(call: PluginCall) {
        val user = call.getString("userId") ?: return call.reject("userId is required")
        run(call) {
            store.activateKey(user)
            QuickLogWidget().updateAll(context)
            QuickLog.enqueue(context)
            null
        }
    }

    @PluginMethod
    fun refresh(call: PluginCall) = run(call) { QuickLog.enqueue(context); null }

    /** Forget the account at once; telling the server to drop the key is best effort. */
    @PluginMethod
    fun disconnect(call: PluginCall) = run(call) {
        val key = store.apiKey
        store.clear()
        QuickLogWidget().updateAll(context)
        key?.let { runCatching { QuickLogApi.revoke(it) } }
        null
    }

    @PluginMethod
    fun requestPin(call: PluginCall) = run(call) {
        if (!manager.requestPinAppWidget(receiver, null, null)) throw IllegalStateException("Your home screen doesn't support adding widgets from apps")
        null
    }
}
