"use server";

import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

/**
 * Secure Administrative Action to elevate or demote system user roles.
 * Enforces SUPER_ADMIN/ADMIN validations to prevent self-elevation or unauthorized escalation.
 */
export async function adminUpdateUserRole(targetUserId: string, newRole: string) {
  const actor = await getSessionIdentity();

  if (!actor || (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN')) {
    return { success: false, error: 'UNAUTHORIZED_OPERATION: Elevated privileges required.' };
  }

  const ACCEPTED_ROLES = ['USER', 'SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'];
  if (!ACCEPTED_ROLES.includes(newRole)) {
    return { success: false, error: 'INVALID_ROLE_PARAMETER: Non-conforming system tag.' };
  }

  if (newRole === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
    return { success: false, error: 'FORBIDDEN: Only SUPER_ADMIN can grant the SUPER_ADMIN role.' };
  }

  const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!targetUser) {
    return { success: false, error: 'Target user not found.' };
  }

  if (targetUser.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
    return { success: false, error: "FORBIDDEN: Only a SUPER_ADMIN can modify another SUPER_ADMIN's role." };
  }

  try {
    await prisma.user.update({
      where: { id: targetUserId },
      data: { role: newRole, sessionVersion: { increment: 1 } }
    });

    revalidatePath(`/admin/users/${targetUserId}`);
    revalidatePath(`/admin/users`);
    return { success: true };
  } catch (e) {
    console.error("Failure executing role mutation:", e);
    return { success: false, error: "Mutation failure." };
  }
}

/**
 * Extreme Danger-Zone Action.
 * Atomically erases the specified User from the database alongside cascading relations.
 */
export async function adminDeleteUser(targetUserId: string) {
  // 1. Establish caller authority context
  const actor = await getSessionIdentity();
  if (!actor || (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN')) {
    throw new Error("UNAUTHORIZED: Super administrative tier required.");
  }

  // 2. Lockdown self-accidental-eviction logic
  if (actor.id === targetUserId) {
    return { success: false, error: "LOCKOUT_PREVENTED: You cannot self-destruct your active session." };
  }

  try {
    // 3. Execute manual hygiene purges on companion tables
    await prisma.watchlistItem.deleteMany({ where: { userId: targetUserId } });
    await prisma.courseLike.deleteMany({ where: { userId: targetUserId } });

    // Fetch user details for audit & telemetry capture prior to deletion
    const victim = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (victim) {
      await prisma.telemetryEvent.create({
        data: {
          eventType: 'ACCOUNT_CANCELLED',
          sourceId: victim.email,
          userId: victim.id,
          metadata: JSON.stringify({
            userId: victim.id,
            email: victim.email,
            name: victim.name,
            plan: victim.plan,
            country: victim.country || 'IN',
            deletedBy: actor.email,
            timestamp: new Date().toISOString()
          })
        }
      }).catch(e => console.error("Telemetry error:", e));
    }

    // 4. Trigger cascading database erasure (Deletes purchases, certificates, and identity)
    await prisma.user.delete({
      where: { id: targetUserId }
    });

    // 5. Purge pathing layouts
    revalidatePath(`/admin/users`);
    return { success: true };
  } catch (e: any) {
    console.error("Severe user deletion failure:", e);
    return { success: false, error: e.message || "Critical data severance failure." };
  }
}
