export default function Logo({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold ${className}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-600 text-sm text-white">D</span>
      DocChat AI
    </span>
  );
}
