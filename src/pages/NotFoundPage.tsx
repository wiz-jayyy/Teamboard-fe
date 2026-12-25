import { ButtonLink } from '@/components/ButtonLink'

export function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="text-muted-foreground">This page doesn't exist, or you don't have access to it.</p>
      <ButtonLink to="/">Go home</ButtonLink>
    </div>
  )
}
