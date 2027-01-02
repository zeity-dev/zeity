import type { MailLocale } from '~~/shared/types/mail';

type EmailWelcomeProps = {
  name: string;
  otp: string;
  locale: MailLocale;
};

type EmailVerificationProps = {
  otp: string;
  locale: MailLocale;
};

type EmailPasswordResetProps = {
  link: string;
  locale: MailLocale;
};

type EmailPasswordResetConfirmationProps = {
  email: string;
  locale: MailLocale;
};

type EmailOrganisationInviteProps = {
  organisation: string;
  link: string;
  locale: MailLocale;
};

type EmailJoinRequestProps = {
  organisation: string;
  userName: string;
  requesterMessage?: string;
  link: string;
  locale: MailLocale;
};

function renderOptions(locale: MailLocale) {
  return {
    pretty: import.meta.dev ?? false,
    plainText: true,
    locale,
  };
}

function renderWelcomeMail(props: Omit<EmailWelcomeProps, 'locale'>, locale: MailLocale) {
  return renderEmailComponent('EmailWelcome', { ...props, locale }, renderOptions(locale));
}

function renderVerificationMail(
  props: Omit<EmailVerificationProps, 'locale'>,
  locale: MailLocale,
) {
  return renderEmailComponent('EmailVerification', { ...props, locale }, renderOptions(locale));
}

function renderPasswordResetMail(
  props: Omit<EmailPasswordResetProps, 'locale'>,
  locale: MailLocale,
) {
  return renderEmailComponent('EmailPasswordReset', { ...props, locale }, renderOptions(locale));
}

function renderPasswordResetConfirmationMail(
  props: Omit<EmailPasswordResetConfirmationProps, 'locale'>,
  locale: MailLocale,
) {
  return renderEmailComponent(
    'EmailPasswordResetConfirmation',
    { ...props, locale },
    renderOptions(locale),
  );
}

function renderOrganisationInviteMail(
  props: Omit<EmailOrganisationInviteProps, 'locale'>,
  locale: MailLocale,
) {
  return renderEmailComponent('EmailOrganisationInvite', { ...props, locale }, renderOptions(locale));
}

function renderJoinRequestMail(props: Omit<EmailJoinRequestProps, 'locale'>, locale: MailLocale) {
  return renderEmailComponent('EmailJoinRequest', { ...props, locale }, renderOptions(locale));
}

export function useMailTemplate() {
  return {
    renderJoinRequestMail,
    renderOrganisationInviteMail,
    renderPasswordResetConfirmationMail,
    renderPasswordResetMail,
    renderVerificationMail,
    renderWelcomeMail,
  };
}
