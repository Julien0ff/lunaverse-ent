// Re-mounted on every navigation, so each page enters with the short .lv-page animation.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="lv-page h-full">{children}</div>
}
