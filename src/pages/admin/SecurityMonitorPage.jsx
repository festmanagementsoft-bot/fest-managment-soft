import SecurityMonitorPanel from "../../components/SecurityMonitorPanel.jsx";

export default function SecurityMonitorPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Website Security &amp; Attack Monitor
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">
          Live report of blocked path scans, XSS/SQLi payload attempts, burst rate-limits, and unauthorized API probes.
        </p>
      </div>

      <SecurityMonitorPanel />
    </div>
  );
}
