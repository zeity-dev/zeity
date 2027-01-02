<script setup lang="ts">
import type { MailLocale } from '~~/shared/types/mail';
import MailLayout from './layouts/MailLayout.vue';

defineProps<{
  email: string;
  locale: MailLocale;
}>();
</script>

<template>
  <MailLayout :preview="$t('emails.passwordResetComplete.subject')" :locale="locale">
    <ESubject>{{ $t('emails.passwordResetComplete.subject') }}</ESubject>

    <EHeading
      as="h1"
      style="margin: 0 0 16px; font-size: 20px; line-height: 28px; font-weight: 700"
    >
      {{ $t('emails.passwordResetComplete.subject') }}
    </EHeading>

    <EText style="margin: 0 0 16px">
      {{ $t('emails.passwordResetComplete.message', { email }) }}
    </EText>
  </MailLayout>
</template>
