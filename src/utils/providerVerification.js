import toast from 'react-hot-toast';

export const isProviderAccountVerified = (user) => {
  if (!user) return false;
  const role = String(user.role || '').toUpperCase();
  if (role === 'ADMIN' || role === 'SUPERADMIN') return true;
  return Boolean(
    user.verificationStatus === 'Verified' ||
    user.verification_status === 'Verified' ||
    user.isVerified === true
  );
};

export const guardProviderVerifiedAction = (user, actionLabel = 'post services or products') => {
  if (isProviderAccountVerified(user)) return true;
  toast.error(
    `Verification Pending: SuperAdmin approval is required before you can ${actionLabel}.`,
    { id: 'provider-verification-required', duration: 4500 }
  );
  return false;
};
