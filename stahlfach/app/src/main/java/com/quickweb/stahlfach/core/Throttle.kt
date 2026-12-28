package com.quickweb.stahlfach.core

/**
 * Wartezeit nach falschen PINs: ab dem 5. Versuch 30 s, dann jeweils doppelt
 * so lang, höchstens eine Stunde.
 *
 * Gezählt wird VOR der Prüfung, damit ein Abschießen der App keinen
 * kostenlosen Versuch bringt. Gemessen wird mit der Laufzeit seit dem
 * Einschalten statt der Uhrzeit, damit ein Verstellen der Uhr nichts nützt;
 * nach einem Neustart beginnt die Wartezeit von vorn.
 */
class Throttle(private val store: Store, private val elapsed: () -> Long, private val bootCount: () -> Int) {

    interface Store {
        var fails: Int
        var since: Long
        var boot: Int
    }

    val fails get() = store.fails

    fun remainingMs(): Long {
        val delay = delayMs(store.fails)
        if (delay == 0L) return 0
        if (store.boot != bootCount()) mark()
        return (delay - (elapsed() - store.since)).coerceIn(0, delay)
    }

    fun begin() {
        store.fails += 1
        mark()
    }

    fun succeeded() {
        store.fails = 0
    }

    private fun mark() {
        store.since = elapsed()
        store.boot = bootCount()
    }

    companion object {
        fun delayMs(fails: Int): Long =
            if (fails < 5) 0 else (30_000L shl (fails - 5).coerceAtMost(7)).coerceAtMost(3_600_000L)
    }
}
