<script setup lang="ts">
import type { MailLocale } from '~~/shared/types/mail';
import MailButton from './components/MailButton.vue';
import MailLayout from './layouts/MailLayout.vue';

defineProps<{
  link: string;
  locale: MailLocale;
}>();
</script>

<template>
  <MailLayout :preview="$t('emails.passwordReset.subject')" :locale="locale">
    <ESubject>{{ $t('emails.passwordReset.subject') }}</ESubject>

    <EHeading
      as="h1"
      style="margin: 0 0 16px; font-size: 20px; line-height: 28px; font-weight: 700"
    >
      {{ $t('emails.passwordReset.subject') }}
    </EHeading>

    <EText style="margin: 0 0 16px">{{ $t('emails.passwordReset.message') }}</EText>

    <ESection style="text-align: center">
      <MailButton :href="link">{{ $t('emails.passwordReset.button') }}</MailButton>
    </ESection>

    <EText style="margin: 0 0 16px; color: #6b7280; font-size: 14px; line-height: 20px">
      {{ $t('emails.passwordReset.expiration') }}
    </EText>
  </MailLayout>
</template>
