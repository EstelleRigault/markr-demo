import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page">
      <h1>Page not found</h1>
      <div className="empty">
        <p className="lede">The address may be mistyped, or the page may have moved.</p>
        <Link className="button-link" href="/tests">See all tests</Link>
      </div>
    </div>
  );
}
