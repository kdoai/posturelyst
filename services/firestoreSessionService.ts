/**
 * Firestore Session Service
 * Persists lightweight session metadata for authenticated users.
 */
import {
    collection,
    doc,
    getDocs,
    limit,
    orderBy,
    query,
    setDoc,
    updateDoc,
} from 'firebase/firestore';

import type { PostureSession } from '../types';
import { db } from './firebaseConfig';

type SessionUpdate = Partial<Pick<PostureSession, 'label' | 'tags' | 'notes'>>;

interface SessionDocument extends Omit<PostureSession, 'dataPoints'> {}

const COLLECTION_PATH = (userId: string) =>
    collection(db, 'users', userId, 'posture_sessions');

function sanitizeForFirestore<T>(value: T): T {
    if (Array.isArray(value)) {
        return value
            .map((item) => sanitizeForFirestore(item))
            .filter((item) => item !== undefined) as unknown as T;
    }

    if (value && typeof value === 'object') {
        const sanitized: Record<string, unknown> = {};
        Object.entries(value as Record<string, unknown>).forEach(([key, val]) => {
            if (val === undefined) {
                return;
            }
            sanitized[key] = sanitizeForFirestore(val);
        });
        return sanitized as unknown as T;
    }

    return value;
}

/**
 * Save (or overwrite) a session document. Only metadata that is useful for listing
 * and analytics is persisted to keep Firestore usage lean.
 */
export async function saveSessionToFirestore(
    userId: string,
    session: PostureSession,
): Promise<void> {
    const { dataPoints, ...sessionMetadata } = session;

    const payload: SessionDocument = sanitizeForFirestore({
        ...sessionMetadata,
    });

    await setDoc(
        doc(COLLECTION_PATH(userId), session.id),
        payload,
        { merge: false },
    );
}

/**
 * Fetch the latest sessions for a user. Data points are intentionally omitted and
 * expected to be hydrated from localStorage on the client.
 */
export async function getSessionsFromFirestore(
    userId: string,
    maxSessions = 100,
): Promise<PostureSession[]> {
    const snapshot = await getDocs(
        query(
            COLLECTION_PATH(userId),
            orderBy('startTime', 'desc'),
            limit(maxSessions),
        ),
    );

    return snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as SessionDocument;

        return {
            ...data,
            id: data.id ?? docSnap.id,
            dataPoints: data.dataPoints ?? [],
        };
    });
}

/**
 * Update mutable fields (label/tags/notes) for a session document.
 */
export async function updateSessionInFirestore(
    userId: string,
    sessionId: string,
    updates: SessionUpdate,
): Promise<void> {
    if (!Object.keys(updates).length) {
        return;
    }

    await updateDoc(doc(COLLECTION_PATH(userId), sessionId), updates);
}
