import { fmtDateTime } from '../../utils/date'

const DEFAULT_ATTRIBUTION = 'IP Geolocation by DB-IP'

/**
 * Location-database status (+ "Download now") and the DB-IP attribution, which the CC BY 4.0
 * licence requires to stay visible wherever the locations are shown.
 */
export default function GeoIpStatus({ geoip, busy, onRefresh }) {
  const downloading = busy || geoip?.downloading
  const loaded = !!geoip?.loaded
  return (
    <div className="card !p-4 text-sm">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="min-w-0">
          {loaded ? (
            <p className="flex items-center gap-2 text-ink-2 dark:text-gray-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span>
                Location database loaded
                {geoip.buildDate && <> · build <b className="font-semibold">{geoip.buildDate}</b></>}
                {geoip.loadedAt && <span className="text-ink-4 dark:text-gray-500"> · loaded {fmtDateTime(geoip.loadedAt)}</span>}
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 mt-1.5" aria-hidden="true" />
              <span>No location database yet — locations show as Unknown.</span>
            </p>
          )}
          {downloading && <p className="text-xs text-ink-3 dark:text-gray-400 mt-1">Downloading the latest IP database — this can take about a minute…</p>}
          {geoip?.lastError && !downloading && (
            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 break-words">Last download failed: {geoip.lastError}</p>
          )}
        </div>
        <button type="button" onClick={onRefresh} disabled={downloading}
          className={`btn btn-sm shrink-0 self-start sm:self-auto ${loaded ? 'btn-outline' : 'btn-primary'}`}>
          {downloading && <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true" />}
          {downloading ? 'Downloading…' : loaded ? 'Update database' : 'Download now'}
        </button>
      </div>
      <p className="mt-3 pt-3 border-t border-ink-7 dark:border-gray-700 text-xs text-ink-3 dark:text-gray-400">
        <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer" className="text-brand dark:text-brand-300 hover:underline">
          {geoip?.attribution || DEFAULT_ATTRIBUTION}
        </a>
        {!/CC BY/i.test(geoip?.attribution || '') && ' — IP location data licensed under CC BY 4.0.'}
      </p>
    </div>
  )
}
