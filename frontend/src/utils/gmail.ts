export function generateGmailLink(args: { to: string; subject: string; body: string }) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(args.to)}&su=${encodeURIComponent(args.subject)}&body=${encodeURIComponent(args.body)}`;
}
