export function generateMailtoLink(args: { to: string; subject: string; body: string }) {
  return `mailto:${args.to}?subject=${encodeURIComponent(args.subject)}&body=${encodeURIComponent(args.body)}`;
}
