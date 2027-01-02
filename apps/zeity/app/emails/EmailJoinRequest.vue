<script setup lang="ts">
import type { MailLocale } from '~~/shared/types/mail';
import MailButton from './components/MailButton.vue';
import MailLayout from './layouts/MailLayout.vue';

defineProps<{
  organisation: string;
  userName: string;
  requesterMessage?: string;
  link: string;
  locale: MailLocale;
}>();
</script>

<template>
  <MailLayout
    :preview="$t('emails.joinRequest.subject', { organisation })"
    :locale="locale"
  >
    <ESubject>{{ $t('emails.joinRequest.subject', { organisation }) }}</ESubject>

    <EHeading
      as="h1"
      style="margin: 0 0 16px; font-size: 20px; line-height: 28px; font-weight: 700"
    >
      {{ $t('emails.joinRequest.subject', { organisation }) }}
    </EHeading>

    <EText style="margin: 0 0 16px">
      {{ $t('emails.joinRequest.message', { userName, organisation }) }}
    </EText>

    <EText v-if="requesterMessage" style="margin: 0 0 16px; color: #6b7280; font-size: 14px">
      {{ $t('emails.joinRequest.requesterMessage', { message: requesterMessage }) }}
    </EText>

    <ESection style="text-align: center">
      <MailButton :href="link">{{ $t('emails.joinRequest.button') }}</MailButton>
    </ESection>
  </MailLayout>
</template>
