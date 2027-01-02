<script setup lang="ts">
import type { MailLocale } from '~~/shared/types/mail';
import MailButton from './components/MailButton.vue';
import MailLayout from './layouts/MailLayout.vue';

defineProps<{
  organisation: string;
  link: string;
  locale: MailLocale;
}>();
</script>

<template>
  <MailLayout
    :preview="$t('emails.invitation.subject', { organisation })"
    :locale="locale"
  >
    <ESubject>{{ $t('emails.invitation.subject', { organisation }) }}</ESubject>

    <EHeading
      as="h1"
      style="margin: 0 0 16px; font-size: 20px; line-height: 28px; font-weight: 700"
    >
      {{ $t('emails.invitation.subject', { organisation }) }}
    </EHeading>

    <EText style="margin: 0 0 16px">
      {{ $t('emails.invitation.message', { organisation }) }}
    </EText>

    <ESection style="text-align: center">
      <MailButton :href="link">{{ $t('emails.invitation.button') }}</MailButton>
    </ESection>
  </MailLayout>
</template>
