import Link from "next/link";

export default function NotFound() {
  return (
    <div style={{ minHeight: "60vh", display: "grid", placeItems: "center", padding: "40px 20px", textAlign: "center" }}>
      <div>
        <h1 style={{ fontSize: "36px", marginBottom: "12px", fontFamily: "'Playfair Display', serif" }}>404 - Page Not Found</h1>
        <p style={{ color: "var(--muted)", marginBottom: "24px" }}>The page you are looking for does not exist.</p>
        <Link href="/" className="primary-button" style={{ display: "inline-block", padding: "10px 24px" }}>
          Return to Home
        </Link>
      </div>
    </div>
  );
}
