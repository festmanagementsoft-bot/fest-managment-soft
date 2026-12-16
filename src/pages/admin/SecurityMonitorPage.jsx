import AdminPageGuide from "../../components/AdminPageGuide.jsx";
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

      <AdminPageGuide
        stepLabel="Management · Active Firewall & Attack Alerts"
        summary="Every suspicious request blocked by the server firewall is logged here with masked source IPs, HTTP status codes, and attack categories."
        tips={[
          "Click any of the 6 category counters (Path Probes, XSS / SQLi, Rate Limits, Auth Fails, Bad Methods, Malformed URI) to filter the table.",
          "Source IPs are automatically masked for privacy; zero personal visitor records or tokens are exposed.",
        ]}
      />

      <SecurityMonitorPanel />
    </div>
  );
}
