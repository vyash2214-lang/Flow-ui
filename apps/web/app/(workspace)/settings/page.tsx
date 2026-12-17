
"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase";

type MessageType = "success" | "error";

const AVATAR_MAX_SIZE = 2 * 1024 * 1024;

const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export default function SettingsPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileMessageType, setProfileMessageType] =
    useState<MessageType>("error");
  const [email, setEmail] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordMessageType, setPasswordMessageType] =
    useState<MessageType>("error");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailMessageType, setEmailMessageType] =
    useState<MessageType>("error");
  const [emailLoading, setEmailLoading] = useState(false);

  const [logoutLoading, setLogoutLoading] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState("");

  // Load the authenticated user's profile.
  useEffect(() => {
    let active = true;

    async function loadProfile() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (!active) return;

        if (error || !user) {
          router.replace("/");
          return;
        }

        setEmail(user.email || "");
        setFullName(user.user_metadata?.full_name || "");
        setAvatarUrl(user.user_metadata?.avatar_url || "");
      } catch {
        if (active) {
          setProfileMessage("Unable to load your profile.");
          setProfileMessageType("error");
        }
      } finally {
        if (active) setProfileLoading(false);
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [router]);

  // Close the confirmation dialog with Escape and prevent background scrolling.
  useEffect(() => {
    if (!deleteDialogOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleteLoading) {
        setDeleteDialogOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [deleteDialogOpen, deleteLoading]);

  function showProfileMessage(value: string, type: MessageType = "error") {
    setProfileMessage(value);
    setProfileMessageType(type);
  }

  function showPasswordMessage(value: string, type: MessageType = "error") {
    setPasswordMessage(value);
    setPasswordMessageType(type);
  }

  function showEmailMessage(value: string, type: MessageType = "error") {
    setEmailMessage(value);
    setEmailMessageType(type);
  }

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    showProfileMessage("");

    const trimmedName = fullName.trim();

    if (!trimmedName) {
      showProfileMessage("Please enter your full name.");
      return;
    }

    if (trimmedName.length > 100) {
      showProfileMessage("Your name must be 100 characters or fewer.");
      return;
    }

    setProfileSaving(true);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: trimmedName,
        },
      });

      if (error) {
        showProfileMessage(error.message);
        return;
      }

      setFullName(trimmedName);
      showProfileMessage("Profile updated successfully.", "success");
    } catch {
      showProfileMessage("Unable to update your profile. Please try again.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];

    if (!file) return;

    showProfileMessage("");

    const extension = AVATAR_TYPES[file.type];

    if (!extension) {
      showProfileMessage("Please select a JPG, PNG, or WebP image.");
      e.target.value = "";
      return;
    }

    if (file.size > AVATAR_MAX_SIZE) {
      showProfileMessage("Your profile picture must be smaller than 2 MB.");
      e.target.value = "";
      return;
    }

    setAvatarLoading(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const filePath = `${user.id}/avatar-${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(filePath);

      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          full_name: fullName.trim(),
          avatar_url: publicUrl,
        },
      });

      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      showProfileMessage(
        "Profile picture updated successfully.",
        "success"
      );
    } catch (err) {
      console.error("Avatar upload error:", err);

      showProfileMessage(
        err instanceof Error
          ? err.message
          : "Unable to upload your profile picture."
      );
    } finally {
      setAvatarLoading(false);
      e.target.value = "";
    }
  }

  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    showPasswordMessage("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      showPasswordMessage("Please fill in all password fields.");
      return;
    }

    if (newPassword.length < 6) {
      showPasswordMessage(
        "Your new password must be at least 6 characters."
      );
      return;
    }

    if (newPassword === currentPassword) {
      showPasswordMessage(
        "Your new password must be different from your current password."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      showPasswordMessage("New passwords do not match.");
      return;
    }

    setPasswordLoading(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user || !user.email) {
        showPasswordMessage("Your session has expired. Please sign in again.");
        router.replace("/");
        return;
      }

      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });

      if (signInError) {
        showPasswordMessage("Your current password is incorrect.");
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        showPasswordMessage(error.message);
        return;
      }

      showPasswordMessage(
        "Your password has been updated successfully.",
        "success"
      );

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      showPasswordMessage(
        "Unable to update your password. Please try again."
      );
    } finally {
      setPasswordLoading(false);
    }
  }

  async function changeEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    showEmailMessage("");

    const trimmedEmail = newEmail.trim();

    if (!trimmedEmail) {
      showEmailMessage("Please enter your new email address.");
      return;
    }

    setEmailLoading(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        showEmailMessage("Your session has expired. Please sign in again.");
        router.replace("/");
        return;
      }

      if (trimmedEmail.toLowerCase() === user.email?.toLowerCase()) {
        showEmailMessage("This is already your current email address.");
        return;
      }

      const { error } = await supabase.auth.updateUser({
        email: trimmedEmail,
      });

      if (error) {
        showEmailMessage(error.message);
        return;
      }

      showEmailMessage(
        "Verification instructions have been sent. Follow the email instructions to complete your email change.",
        "success"
      );

      setNewEmail("");
    } catch {
      showEmailMessage("Unable to update your email. Please try again.");
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteLoading) return;

    if (deleteConfirmation !== "DELETE") {
      setDeleteMessage("Please type DELETE to confirm.");
      return;
    }

    setDeleteLoading(true);
    setDeleteMessage("");

    try {
      const response = await fetch("/api/delete-account", {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error || "Unable to delete your account."
        );
      }

      if (!data?.success) {
        throw new Error("Account deletion could not be confirmed.");
      }

      setDeleteDialogOpen(false);
      router.replace("/");
      router.refresh();
    } catch (error) {
      setDeleteMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleLogout() {
    if (logoutLoading) return;

    setLogoutLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      router.replace("/");
      router.refresh();
    } catch (error) {
      console.error("Sign out error:", error);
      showProfileMessage(
        error instanceof Error
          ? error.message
          : "Unable to sign out. Please try again."
      );
      setLogoutLoading(false);
    }
  }

  const inputClass =
    "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1220] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:opacity-60";

  const labelClass = "mb-2 block text-sm font-medium text-slate-300";

  const cardClass =
    "min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.12)] sm:p-6";

  const primaryButton =
    "inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";

  const sectionHeader = (
    title: string,
    description: string,
    icon: string
  ) => (
    <div className="mb-6 flex min-w-0 items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/15 bg-blue-500/10 text-lg text-blue-400">
        {icon}
      </div>

      <div className="min-w-0">
        <h2 className="break-words text-base font-semibold text-[#E8EEF7]">
          {title}
        </h2>
        <p className="mt-1 break-words text-sm leading-relaxed text-slate-400">
          {description}
        </p>
      </div>
    </div>
  );

  const message = (value: string, type: MessageType = "error") => {
    if (!value) return null;

    return (
      <div
        role={type === "error" ? "alert" : "status"}
        aria-live={type === "error" ? "assertive" : "polite"}
        className={`mt-4 break-words rounded-xl border px-4 py-3 text-sm ${
          type === "success"
            ? "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300"
            : "border-amber-500/20 bg-amber-500/[0.07] text-amber-300"
        }`}
      >
        {value}
      </div>
    );
  };

  if (profileLoading) {
    return (
      <main className="flex min-h-screen w-full min-w-0 items-center justify-center overflow-x-hidden bg-[#0B1220] px-4 text-sm text-slate-400">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-blue-500/20 border-t-blue-500" />
          Loading settings...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6 sm:space-y-7">
        {/* Page heading */}
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
            Account management
          </div>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Settings
          </h1>

          <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-slate-400">
            Manage your profile, login credentials, and account security.
          </p>
        </div>

        {/* Profile section */}
        <section className={cardClass}>
          {sectionHeader(
            "Your profile",
            "Manage your personal information and profile picture.",
            "◎"
          )}

          <div className="mb-7 flex min-w-0 flex-col gap-4 rounded-xl border border-[#26364D] bg-[#0E192A] p-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#30435E] bg-blue-500/10 text-2xl font-semibold text-blue-300">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Profile picture"
                  className="h-full w-full object-cover"
                />
              ) : (
                (fullName.trim()[0] || email[0] || "?").toUpperCase()
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="break-words text-lg font-semibold">
                {fullName || "Your name"}
              </p>
              <p className="mt-1 break-all text-sm text-slate-400">
                {email}
              </p>
              <p className="mt-2 break-words text-xs text-slate-500">
                Your profile picture appears across your Flow account.
              </p>
            </div>

            <div className="w-full shrink-0 sm:w-auto">
              <label
                className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#30435E] bg-[#17243A] px-4 py-2.5 text-sm font-medium text-slate-200 transition sm:w-auto ${
                  avatarLoading
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:border-blue-500/50 hover:bg-[#1C2D48]"
                }`}
              >
                {avatarLoading ? "Uploading..." : "Change picture"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  disabled={avatarLoading}
                  className="sr-only"
                  aria-label="Upload profile picture"
                />
              </label>

              <p className="mt-2 text-center text-[11px] text-slate-500">
                JPG, PNG or WebP · Max 2 MB
              </p>
            </div>
          </div>

          <form onSubmit={saveProfile} className="min-w-0 space-y-5">
            <div className="min-w-0">
              <label htmlFor="full-name" className={labelClass}>
                Full name
              </label>
              <input
                id="full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                maxLength={100}
                autoComplete="name"
                className={inputClass}
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="profile-email" className={labelClass}>
                Email address
              </label>
              <input
                id="profile-email"
                type="email"
                value={email}
                disabled
                className={`${inputClass} cursor-not-allowed opacity-60`}
              />
              <p className="mt-2 break-words text-xs text-slate-500">
                To change your email address, use the section below.
              </p>
            </div>

            <div className="flex min-w-0 flex-col gap-3 border-t border-[#26364D] pt-5 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={profileSaving || avatarLoading}
                className={primaryButton}
              >
                {profileSaving ? "Saving..." : "Save profile"}
              </button>

              <span className="break-words text-xs text-slate-500">
                Changes are saved to your account.
              </span>
            </div>
          </form>

          {message(profileMessage, profileMessageType)}
        </section>

        {/* Password section */}
        <section className={cardClass}>
          {sectionHeader(
            "Change password",
            "Update your password to keep your account secure.",
            "⌑"
          )}

          <form onSubmit={changePassword} className="min-w-0 space-y-5">
            <div className="min-w-0">
              <label htmlFor="current-password" className={labelClass}>
                Current password
              </label>
              <input
                id="current-password"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                autoComplete="current-password"
                className={inputClass}
              />
            </div>

            <div className="grid min-w-0 gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="new-password" className={labelClass}>
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  className={inputClass}
                />
                <p className="mt-2 text-xs text-slate-500">
                  Minimum 6 characters.
                </p>
              </div>

              <div className="min-w-0">
                <label htmlFor="confirm-password" className={labelClass}>
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="border-t border-[#26364D] pt-5">
              <button
                type="submit"
                disabled={passwordLoading}
                className={primaryButton}
              >
                {passwordLoading ? "Updating..." : "Update password"}
              </button>
            </div>

            {message(passwordMessage, passwordMessageType)}
          </form>
        </section>

        {/* Email section */}
        <section className={cardClass}>
          {sectionHeader(
            "Change email address",
            "Update the email address associated with your Flow account.",
            "✉"
          )}

          <div className="mb-5 rounded-xl border border-blue-500/15 bg-blue-500/[0.055] p-4">
            <p className="text-sm font-medium text-blue-200">
              Email verification required
            </p>
            <p className="mt-1 break-words text-xs leading-relaxed text-slate-400">
              Supabase will send verification instructions before completing
              your email change.
            </p>
          </div>

          <form onSubmit={changeEmail} className="min-w-0 space-y-5">
            <div className="min-w-0">
              <label htmlFor="new-email" className={labelClass}>
                New email address
              </label>
              <input
                id="new-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="newemail@example.com"
                autoComplete="email"
                className={inputClass}
              />
            </div>

            <div className="border-t border-[#26364D] pt-5">
              <button
                type="submit"
                disabled={emailLoading}
                className={primaryButton}
              >
                {emailLoading ? "Sending..." : "Update email"}
              </button>
            </div>

            {message(emailMessage, emailMessageType)}
          </form>
        </section>

        {/* Session section */}
        <section className="min-w-0 rounded-2xl border border-red-500/15 bg-[#111C2E] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.12)] sm:p-6">
          <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/15 bg-red-500/10 text-lg text-red-400">
                ↗
              </div>

              <div className="min-w-0">
                <h2 className="text-base font-semibold">Sign out</h2>
                <p className="mt-1 break-words text-sm text-slate-400">
                  End your current Flow session on this device.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={logoutLoading}
              className="min-h-11 w-full rounded-xl border border-red-500/25 bg-red-500/[0.08] px-5 py-2.5 text-sm font-semibold text-red-400 transition hover:border-red-500/40 hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {logoutLoading ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </section>

        {/* Delete account section */}
        <section className="min-w-0 rounded-2xl border border-red-500/20 bg-[#111C2E] p-4 sm:p-6">
          <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-red-400">
                Delete account
              </h2>

              <p className="mt-1 max-w-xl break-words text-sm leading-relaxed text-slate-400">
                Permanently delete your Flow account. This action cannot be
                undone.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setDeleteConfirmation("");
                setDeleteMessage("");
                setDeleteDialogOpen(true);
              }}
              className="min-h-11 w-full shrink-0 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/20 sm:w-auto"
            >
              Delete account
            </button>
          </div>
        </section>

        {/* Delete account confirmation dialog */}
        {deleteDialogOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/70 p-2 backdrop-blur-sm sm:items-center sm:p-5"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !deleteLoading) {
                setDeleteDialogOpen(false);
              }
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              aria-describedby="delete-account-description"
              className="my-auto w-full max-w-md rounded-2xl border border-red-500/20 bg-[#111C2E] p-4 shadow-2xl sm:p-6"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-2xl text-red-400 sm:mb-5 sm:h-12 sm:w-12">
                !
              </div>

              <h2
                id="delete-account-title"
                className="text-lg font-semibold text-white sm:text-xl"
              >
                Delete your account?
              </h2>

              <p
                id="delete-account-description"
                className="mt-3 break-words text-sm leading-relaxed text-slate-400"
              >
                This permanently deletes your Flow authentication account.
                You may lose access to your profile and associated business
                data. This action cannot be undone.
              </p>

              <div className="mt-5 sm:mt-6">
                <label
                  htmlFor="delete-confirmation"
                  className="mb-2 block text-sm font-medium text-slate-300"
                >
                  Type DELETE to confirm
                </label>

                <input
                  id="delete-confirmation"
                  type="text"
                  value={deleteConfirmation}
                  onChange={(e) => {
                    setDeleteConfirmation(e.target.value);
                    setDeleteMessage("");
                  }}
                  placeholder="Type DELETE"
                  disabled={deleteLoading}
                  autoComplete="off"
                  className={inputClass}
                />
              </div>

              {deleteMessage && (
                <p
                  role="alert"
                  className="mt-3 break-words text-sm text-red-400"
                >
                  {deleteMessage}
                </p>
              )}

              <div className="mt-5 flex flex-col-reverse gap-3 sm:mt-6 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={() => setDeleteDialogOpen(false)}
                  className="min-h-11 w-full rounded-xl border border-[#30435E] px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-[#1C2D48] disabled:opacity-50 sm:w-auto"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={
                    deleteLoading || deleteConfirmation !== "DELETE"
                  }
                  onClick={handleDeleteAccount}
                  className="min-h-11 w-full rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                >
                  {deleteLoading ? "Deleting..." : "Permanently delete"}
                </button>
              </div>
            </div>
          </div>
        )}

        <p className="pb-3 text-center text-xs text-slate-600">
          Flow · Account settings
        </p>
      </div>
    </main>
  );
}
