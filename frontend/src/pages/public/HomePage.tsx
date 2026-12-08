import { AlertTriangle } from 'lucide-react';
import { Skeleton } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { usePublicEvent } from '@/features/public-queries';
import { About, Agenda, Hero, Materials, Objectives, RegisterCta, Stakeholders, Venue } from '@/features/landing/sections';

export function HomePage() {
  const { data: event, isLoading, isError, refetch } = usePublicEvent();

  if (isLoading) {
    return (
      <div className="container space-y-6 py-16" aria-busy="true" aria-label="Loading event information">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (isError || !event) {
    return (
      <div className="container py-24 text-center">
        <AlertTriangle className="mx-auto mb-4 h-10 w-10 text-warning" aria-hidden />
        <h1 className="text-xl font-semibold">Event information is temporarily unavailable</h1>
        <p className="mt-2 text-muted-foreground">Please check your connection and try again.</p>
        <Button className="mt-6" onClick={() => refetch()}>Retry</Button>
      </div>
    );
  }
  return (
    <>
      <Hero event={event} />
      <About event={event} />
      <Objectives event={event} />
      <Stakeholders event={event} />
      <Agenda event={event} />
      <Venue event={event} />
      <Materials />
      <RegisterCta event={event} />
    </>
  );
}
