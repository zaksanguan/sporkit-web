import { redirect } from 'next/navigation'

// The Thai lines now live in the Review tab of the dashboard (Review > Thai).
export default function Page() {
  redirect('/admin')
}
