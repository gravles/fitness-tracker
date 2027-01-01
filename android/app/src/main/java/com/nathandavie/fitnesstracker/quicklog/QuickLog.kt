package com.nathandavie.fitnesstracker.quicklog

import android.content.Context
import android.util.Log
import androidx.glance.appwidget.updateAll
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.IOException
import java.time.Instant
import java.time.LocalDate
import java.util.concurrent.TimeUnit

/**
 * Logging from outside the app. Every change is stored on the phone first and
 * shown at once; sending it is a background job that survives lost signal, the
 * process being killed and restarts.
 */
object QuickLog {
    private const val UNDO_SECONDS = 30L
    private val sending = Mutex()

    fun today(): String = LocalDate.now().toString()

    suspend fun log(context: Context, foods: List<Food>, source: String): List<Entry> {
        if (foods.isEmpty()) return emptyList()
        val entries = foods.map { Entry.create(it, source) }
        QuickLogStore.get(context).update {
            it.copy(pending = it.pending + PendingOp.add(entries, entries.first().date), undoable = (it.undoable + entries).takeLast(20), problem = null)
        }
        changed(context)
        return entries
    }

    /** Queued behind the entry it takes back, so the order is always right. */
    suspend fun undo(context: Context, entry: Entry) {
        QuickLogStore.get(context).update { s ->
            val removal = PendingOp.remove(entry, entry.date)
            // Already on its way: a double tap must not subtract twice
            if (s.pending.any { it.body.optString("remove") == entry.id }) s
            else s.copy(pending = s.pending + removal, undoable = s.undoable.filter { it.id != entry.id })
        }
        changed(context)
    }

    private suspend fun changed(context: Context) {
        QuickLogWidget().updateAll(context)
        enqueue(context, delaySeconds = 0)
        // Later: drop the Undo buttons and fetch fresh suggestions
        enqueue(context, delaySeconds = UNDO_SECONDS)
    }

    /** Send what is waiting, then fetch the latest. Throws IOException when there is no connection. */
    suspend fun sync(context: Context) = sending.withLock {
        val store = QuickLogStore.get(context)
        val key = store.apiKey ?: return@withLock
        try {
            while (true) {
                val op = store.state.value.pending.firstOrNull() ?: break
                try {
                    val day = QuickLogApi.post(key, op.body)
                    store.update { s ->
                        val rest = s.copy(pending = s.pending.drop(1))
                        // Totals for another day (sent after midnight) must not become today's
                        if (op.date == today()) rest.withServerDay(day) else rest
                    }
                } catch (e: RequestRefused) {
                    Log.e(QuickLogStore.TAG, "The server refused an entry", e)
                    store.update { it.copy(pending = it.pending.drop(1), problem = "One entry couldn't be saved") }
                }
            }
            val fresh = QuickLogApi.state(key, today())
            store.update { s -> if (s.pending.isEmpty()) s.refreshed(fresh) else s }
        } catch (e: KeyRejected) {
            store.markRevoked()
        }
    }

    suspend fun expireUndo(context: Context) {
        QuickLogStore.get(context).update { it.undoExpired(Instant.now().minusSeconds(UNDO_SECONDS - 2)) }
    }

    fun enqueue(context: Context, delaySeconds: Long = 0) {
        val tidy = delaySeconds > 0
        val work = OneTimeWorkRequestBuilder<SyncWorker>()
            .setInputData(workDataOf("tidy" to tidy))
            .setInitialDelay(delaySeconds, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            // Tidying up must happen offline too
            .setConstraints(Constraints.Builder().setRequiredNetworkType(if (tidy) NetworkType.NOT_REQUIRED else NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            if (tidy) "quick-log-tidy" else "quick-log-sync",
            // Replace, so a new entry never waits out an earlier retry delay. Interrupted sends are repeated safely.
            ExistingWorkPolicy.REPLACE,
            work,
        )
    }
}

class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val tidy = inputData.getBoolean("tidy", false)
        if (tidy) QuickLog.expireUndo(applicationContext)
        val result = try {
            QuickLog.sync(applicationContext)
            Result.success()
        } catch (e: IOException) {
            // Food still waiting keeps trying. A plain refresh can wait for the next one.
            val waiting = QuickLogStore.get(applicationContext).state.value.pending.isNotEmpty()
            if (waiting && !tidy) Result.retry() else Result.success()
        }
        QuickLogWidget().updateAll(applicationContext)
        return result
    }
}
