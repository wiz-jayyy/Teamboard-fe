import { Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage } from '@/lib/api'
import { useCreateWorkspace, useWorkspaces } from '@/lib/queries'

export function WorkspacesPage() {
  const { data: workspaces, isLoading } = useWorkspaces()

  return (
    <div className="mx-auto w-full max-w-5xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Your workspaces</h1>
        <CreateWorkspaceDialog />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28" />)}
        {workspaces?.map((ws) => (
          <Link key={ws.id} to={`/w/${ws.id}`}>
            <Card className="h-full transition hover:border-primary/40 hover:shadow-md">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="size-4 text-muted-foreground" />
                  {ws.name}
                </CardTitle>
                <CardDescription>
                  <Badge variant="secondary" className="capitalize">{ws.role}</Badge>
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

function CreateWorkspaceDialog() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const create = useCreateWorkspace()
  const navigate = useNavigate()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus /> New workspace
      </DialogTrigger>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate(name, {
              onSuccess: (ws) => {
                setOpen(false)
                setName('')
                navigate(`/w/${ws.id}`)
              },
              onError: (err) => toast.error(errorMessage(err)),
            })
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>New workspace</DialogTitle>
          </DialogHeader>
          <Input placeholder="e.g. Product team" value={name} onChange={(e) => setName(e.target.value)} autoFocus required maxLength={80} />
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !name.trim()}>Create</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
