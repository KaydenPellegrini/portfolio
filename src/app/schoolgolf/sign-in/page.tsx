import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { signOut } from '../actions'
import { Contours } from '@/schoolgolf/components/Contours'
import { getSession } from '@/schoolgolf/lib/data'
import { SignInForm } from './SignInForm'

export const metadata: Metadata = { title: 'Sign in' }

export default async function SignIn() {
  const session = await getSession()
  if (typeof session === 'object') redirect('/schoolgolf')
  return (
    <div className="gate">
      <Contours className="backdrop" />
      <div>
        <h1 className="school">SCHOOL<br />GOLF</h1>
        <p className="quiet">Powered by Fairway</p>
      </div>
      <div className="rule" />
      {session === 'unlisted' ? (
        <form action={signOut} className="form">
          <p>You are signed in, but no teacher has added this email address yet. Ask them to add you, then reload this page.</p>
          <button>Use a different email</button>
        </form>
      ) : (
        <SignInForm />
      )}
    </div>
  )
}
