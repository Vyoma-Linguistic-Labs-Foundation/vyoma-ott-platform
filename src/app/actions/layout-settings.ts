"use server";

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';

export async function updateChannel(formData: FormData) {
  await requireAdmin();
  const id = formData.get('id') as string;
  const name = formData.get('name') as string;
  const url = formData.get('url') as string;
  const icon = formData.get('icon') as string;
  const order = parseInt(formData.get('order') as string || "0");

  await prisma.homepageChannel.update({
    where: { id },
    data: { name, url, icon, order }
  });
  
  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function addChannel(formData: FormData) {
  await requireAdmin();
  const name = formData.get('name') as string || "New Channel";
  const url = formData.get('url') as string || "/";
  const icon = formData.get('icon') as string || "⭐";
  const order = parseInt(formData.get('order') as string || "100");

  await prisma.homepageChannel.create({
    data: { name, url, icon, order, active: true }
  });
  
  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function toggleChannel(id: string, active: boolean) {
  await requireAdmin();
  await prisma.homepageChannel.update({
    where: { id },
    data: { active }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function deleteChannel(id: string) {
  await requireAdmin();
  await prisma.homepageChannel.delete({
    where: { id }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function addSection(formData: FormData) {
  await requireAdmin();
  const title = formData.get('title') as string;
  const category = formData.get('category') as string;
  const order = parseInt(formData.get('order') as string || "0");

  await prisma.homepageSection.create({
     data: {
       title,
       category,
       order,
       active: true
     }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function deleteSection(formData: FormData) {
  await requireAdmin();
  const id = formData.get('id') as string;
  await prisma.homepageSection.delete({ where: { id } });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function updateSection(formData: FormData) {
  await requireAdmin();
  const id = formData.get('id') as string;
  const title = formData.get('title') as string;
  const category = formData.get('category') as string;
  const order = parseInt(formData.get('order') as string || "0");

  await prisma.homepageSection.update({
    where: { id },
    data: {
      title,
      category,
      order
    }
  });

  revalidatePath('/admin/layout-settings');
  revalidatePath('/');
}

export async function toggleKnowledgeRoadmap(enabled: boolean) {
  await requireAdmin();
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_KNOWLEDGE_ROADMAP' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'FEATURE_KNOWLEDGE_ROADMAP', value: enabled ? 'true' : 'false' }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/profile');
}

export async function toggleShortsFeature(enabled: boolean) {
  await requireAdmin();
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_SHORTS' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'FEATURE_SHORTS', value: enabled ? 'true' : 'false' }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/', 'layout');
}

export async function toggleBlogFeature(enabled: boolean) {
  await requireAdmin();
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_BLOG' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'FEATURE_BLOG', value: enabled ? 'true' : 'false' }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/', 'layout');
}

export async function toggleHotstarChannelsFeature(enabled: boolean) {
  await requireAdmin();
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_HOTSTAR_CHANNELS' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'FEATURE_HOTSTAR_CHANNELS', value: enabled ? 'true' : 'false' }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/', 'layout');
}

export async function toggleScriptSwitcherFeature(enabled: boolean) {
  await requireAdmin();
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_SCRIPT_SWITCHER' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'FEATURE_SCRIPT_SWITCHER', value: enabled ? 'true' : 'false' }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/', 'layout');
}

export async function toggleGamificationStreaksFeature(enabled: boolean) {
  await requireAdmin();
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_GAMIFICATION_STREAKS' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'FEATURE_GAMIFICATION_STREAKS', value: enabled ? 'true' : 'false' }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/', 'layout');
}

export async function toggleAiPronunciationFeature(enabled: boolean) {
  await requireAdmin();
  const value = enabled ? 'true' : 'false';
  await prisma.systemSetting.upsert({
    where: { key: 'FEATURE_AI_PRONUNCIATION' },
    update: { value },
    create: { key: 'FEATURE_AI_PRONUNCIATION', value }
  });
  await prisma.systemSetting.upsert({
    where: { key: 'SANSKRIT_COACH_ENABLED' },
    update: { value, updatedAt: new Date() },
    create: { key: 'SANSKRIT_COACH_ENABLED', value, updatedAt: new Date() }
  });
  revalidatePath('/admin/layout-settings');
  revalidatePath('/admin/sanskrit-settings');
  revalidatePath('/', 'layout');
}
