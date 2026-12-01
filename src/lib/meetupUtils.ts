import type {
  CarpoolPassenger,
  CarpoolRide,
  Meetup,
  MeetupAttendee,
} from '../types/unilife';

export interface MeetupSpotsMeta {
  attendees: MeetupAttendee[];
  participantIds: string[];
  takenSpots: number;
  maxSpots: number;
  remainingSpots: number;
  isFull: boolean;
  isJoined: boolean;
  attendeeNames: string[];
}

export interface CarpoolSpotsMeta {
  passengers: CarpoolPassenger[];
  participantIds: string[];
  takenSeats: number;
  totalSeats: number;
  availableSeats: number;
  isFull: boolean;
  isJoined: boolean;
  isDriver: boolean;
  passengerNames: string[];
}

export function normalizeMeetupMaxSpots(rawMaxSpots: unknown, fallbackTakenCount = 0): number {
  const parsed = Number(rawMaxSpots);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return Math.min(100, Math.max(4, fallbackTakenCount + 1));
  }
  return Math.min(100, Math.max(2, Math.round(parsed)));
}

export function normalizeCarpoolTotalSeats(rawSeats: unknown, fallbackTakenCount = 0): number {
  const parsed = Number(rawSeats);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return Math.min(6, Math.max(3, fallbackTakenCount));
  }
  return Math.min(6, Math.max(1, Math.round(parsed)));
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
  const participantIds = attendees.map((a) => a.userId);

  const fallbackCount = Number.isFinite(Number(meetup.attendeesCount))
    ? Math.max(0, Math.round(Number(meetup.attendeesCount)))
    : 0;
  const takenSpots = hasLoadedAttendees ? participantIds.length : fallbackCount;
  const maxSpots = normalizeMeetupMaxSpots(meetup.maxSpots, takenSpots);
  const remainingSpots = Math.max(0, Number(maxSpots) - takenSpots);
  const isFull = remainingSpots === 0;
  const isJoined = Boolean(currentUid && participantIds.includes(currentUid));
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
    participantIds,
    takenSpots,
    maxSpots,
    remainingSpots,
    isFull,
    isJoined,
    attendeeNames,
  };
}

const SEED_CARPOOL_IDS = new Set(['car-1', 'car-2', 'car-3', 'car-4']);

export function getCarpoolSpotsMeta(
  ride: CarpoolRide,
  passengersMap: Record<string, CarpoolPassenger[]>,
  currentUid?: string | null
): CarpoolSpotsMeta {
  const hasLoadedPassengers = Object.prototype.hasOwnProperty.call(passengersMap, ride.id);
  const rawPassengers = hasLoadedPassengers ? passengersMap[ride.id] : [];

  const deduped = new Map<string, CarpoolPassenger>();
  for (const pax of rawPassengers) {
    if (pax && pax.userId && !deduped.has(pax.userId)) {
      deduped.set(pax.userId, pax);
    }
  }
  const passengers = Array.from(deduped.values());
  const participantIds = passengers.map((p) => p.userId);

  const fallbackCount = Number.isFinite(Number(ride.passengersCount))
    ? Math.max(0, Math.round(Number(ride.passengersCount)))
    : 0;
  const takenSeats = hasLoadedPassengers ? participantIds.length : fallbackCount;
  const totalSeats = normalizeCarpoolTotalSeats(ride.seatsAvailable, takenSeats);
  const availableSeats = Math.max(0, Number(totalSeats) - takenSeats);
  const isFull = availableSeats === 0;
  const isJoined = Boolean(currentUid && participantIds.includes(currentUid));
  const isDriver = Boolean(
    currentUid && ride.userId === currentUid && !SEED_CARPOOL_IDS.has(ride.id)
  );
  const passengerNames =
    passengers.length > 0
      ? passengers.map((p) => p.name)
      : ride.previewPassengers && ride.previewPassengers.length > 0
      ? ride.previewPassengers
      : [];

  return {
    passengers,
    participantIds,
    takenSeats,
    totalSeats,
    availableSeats,
    isFull,
    isJoined,
    isDriver,
    passengerNames,
  };
}
