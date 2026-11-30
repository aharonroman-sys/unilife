import type { Meetup, MeetupAttendee } from '../types/unilife';

export interface MeetupSpotsMeta {
  attendees: MeetupAttendee[];
  takenSpots: number;
  maxSpots: number;
  remainingSpots: number;
  isFull: boolean;
  isJoined: boolean;
  attendeeNames: string[];
}

export function getMeetupSpotsMeta(
  meetup: Meetup,
  attendeesMap: Record<string, MeetupAttendee[]>,
  currentUid?: string | null
): MeetupSpotsMeta {
  const hasLoadedAttendees = Object.prototype.hasOwnProperty.call(attendeesMap, meetup.id);
  const rawAttendees = hasLoadedAttendees ? attendeesMap[meetup.id] : [];

  const deduped = new Map<string, MeetupAttendee>();
  for (const att of rawAttendees) {
    if (att && att.userId && !deduped.has(att.userId)) {
      deduped.set(att.userId, att);
    }
  }
  const attendees = Array.from(deduped.values());

  const maxSpots = Math.max(1, Number(meetup.maxSpots) || 1);
  const rawTaken = hasLoadedAttendees
    ? attendees.length
    : Math.max(0, Number(meetup.attendeesCount) || 0);
  const takenSpots = Math.min(maxSpots, rawTaken);
  const remainingSpots = Math.max(0, maxSpots - takenSpots);
  const isFull = remainingSpots === 0;
  const isJoined = Boolean(
    currentUid && attendees.some((a) => a.userId === currentUid)
  );
  const attendeeNames =
    attendees.length > 0
      ? attendees.map((a) => a.name)
      : meetup.previewAttendees && meetup.previewAttendees.length > 0
      ? meetup.previewAttendees
      : takenSpots > 0
      ? [meetup.creatorName]
      : [];

  return {
    attendees,
    takenSpots,
    maxSpots,
    remainingSpots,
    isFull,
    isJoined,
    attendeeNames,
  };
}
