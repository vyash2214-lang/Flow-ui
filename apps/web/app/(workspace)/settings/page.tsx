
"use client";

import { useEffect, useState, type FormEvent, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase";

export default function SettingsPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [email, setEmail] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (error || !user) {
          router.replace("/");
          return;
        }

        setEmail(user.email || "");
        setFullName(user.user_metadata?.full_name || "");
        setAvatarUrl(user.user_metadata?.avatar_url || "");
      } catch {
        setProfileMessage("Unable to load your profile.");
      } finally {
        setProfileLoading(false);
      }
    }

    loadProfile();
  }, [router]);

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileMessage("");

    if (!fullName.trim()) {
      setProfileMessage("Please enter your full name.");
      return;
    }

    setProfileSaving(true);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: fullName.trim(),
        },
      });

      if (error) {
        setProfileMessage(error.message);
        return;
      }

      setProfileMessage("Profile updated successfully.");
    } catch {
      setProfileMessage("Unable to update your profile.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];

    if (!file) return;

    setProfileMessage("");

    if (!file.type.startsWith("image/")) {
      setProfileMessage("Please select an image file.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setProfileMessage("Image must be smaller than 5 MB.");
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

      const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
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
      setProfileMessage("Profile picture updated successfully.");
    } catch (err) {
      console.error("Avatar upload error:", err);
      setProfileMessage(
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
    setPasswordMessage("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordMessage("Please fill in all password fields.");
      return;
    }

    if (newPassword.length < 6) {
      setPasswordMessage("Your new password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage("New passwords do not match.");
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
        setPasswordMessage("Your session has expired. Please sign in again.");
        router.replace("/");
        return;
      }

      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });

      if (signInError) {
        setPasswordMessage("Your current password is incorrect.");
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPasswordMessage(error.message);
        return;
      }

      setPasswordMessage("Your password has been updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setPasswordMessage("Unable to update your password. Please try again.");
    } finally {
      setPasswordLoading(false);
    }
  }

  async function changeEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEmailMessage("");

    if (!newEmail.trim()) {
      setEmailMessage("Please enter your new email address.");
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
        setEmailMessage("Your session has expired. Please sign in again.");
        router.replace("/");
        return;
      }

      if (newEmail.trim().toLowerCase() === user.email?.toLowerCase()) {
        setEmailMessage("This is already your current email address.");
        return;
      }

      const { error } = await supabase.auth.updateUser({
        email: newEmail.trim(),
      });

      if (error) {
        setEmailMessage(error.message);
        return;
      }

      setEmailMessage(
        "Verification instructions have been sent. Follow the email instructions to complete your email change."
      );

      setNewEmail("");
    } catch {
      setEmailMessage("Unable to update your email. Please try again.");
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/");
  }

  const inputClass =
    "w-full rounded-xl border border-[#26364D] bg-[#0B1220] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

  const labelClass =
    "mb-2 block text-sm font-medium text-slate-300";

  const cardClass =
    "rounded-2xl border border-[#26364D] bg-[#111C2E] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] sm:p-6";

  const primaryButton =
    "inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50";

  const sectionHeader = (title: string, description: string, icon: string) => (
    <div className="mb-6 flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/15 bg-blue-500/10 text-lg text-blue-400">
        {icon}
      </div>
      <div>
        <h2 className="text-base font-semibold text-[#E8EEF7]">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-400">
          {description}
        </p>
      </div>
    </div>
  );

  const message = (value: string, type: "success" | "error" = "error") => {
    if (!value) return null;

    return (
      <div
        role="status"
        className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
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
      <main className="flex min-h-screen items-center justify-center bg-[#0B1220] text-sm text-slate-400">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-500/20 border-t-blue-500" />
          Loading settings...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B1220] px-4 py-7 text-[#E8EEF7] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-7">

        {/* Page heading */}
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
            Account management
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Settings
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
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

          <div className="mb-7 flex flex-col gap-5 rounded-xl border border-[#26364D] bg-[#0E192A] p-4 sm:flex-row sm:items-center">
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
              <p className="truncate text-lg font-semibold">
                {fullName || "Your name"}
              </p>
              <p className="mt-1 truncate text-sm text-slate-400">
                {email}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Your profile picture appears across your Flow account.
              </p>
            </div>

            <div className="shrink-0">
              <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[#30435E] bg-[#17243A] px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-blue-500/50 hover:bg-[#1C2D48]">
                {avatarLoading ? "Uploading..." : "Change picture"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  disabled={avatarLoading}
                  className="hidden"
                />
              </label>
              <p className="mt-2 text-center text-[11px] text-slate-500">
                Maximum 5 MB
              </p>
            </div>
          </div>

          <form onSubmit={saveProfile} className="space-y-5">
            <div>
              <label className={labelClass}>Full name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                maxLength={100}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Email address</label>
              <input
                type="email"
                value={email}
                disabled
                className={`${inputClass} cursor-not-allowed opacity-60`}
              />
              <p className="mt-2 text-xs text-slate-500">
                To change your email address, use the section below.
              </p>
            </div>

            <div className="flex flex-col gap-3 border-t border-[#26364D] pt-5 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={profileSaving}
                className={primaryButton}
              >
                {profileSaving ? "Saving..." : "Save profile"}
              </button>
              <span className="text-xs text-slate-500">
                Changes are saved to your account.
              </span>
            </div>
          </form>

          {message(
            profileMessage,
            profileMessage.includes("successfully") ? "success" : "error"
          )}
        </section>

        {/* Password section */}
        <section className={cardClass}>
          {sectionHeader(
            "Change password",
            "Update your password to keep your account secure.",
            "⌑"
          )}

          <form onSubmit={changePassword} className="space-y-5">
            <div>
              <label className={labelClass}>Current password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                autoComplete="current-password"
                className={inputClass}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>New password</label>
                <input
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

              <div>
                <label className={labelClass}>Confirm new password</label>
                <input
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

            {message(
              passwordMessage,
              passwordMessage.includes("successfully") ? "success" : "error"
            )}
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
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Supabase will send verification instructions before completing
              your email change.
            </p>
          </div>

          <form onSubmit={changeEmail} className="space-y-5">
            <div>
              <label className={labelClass}>New email address</label>
              <input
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

            {message(
              emailMessage,
              emailMessage.includes("sent") ? "success" : "error"
            )}
          </form>
        </section>

        {/* Session section */}
        <section className="rounded-2xl border border-red-500/15 bg-[#111C2E] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] sm:p-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/15 bg-red-500/10 text-lg text-red-400">
                ↗
              </div>
              <div>
                <h2 className="text-base font-semibold">Sign out</h2>
                <p className="mt-1 text-sm text-slate-400">
                  End your current Flow session on this device.
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="rounded-xl border border-red-500/25 bg-red-500/[0.08] px-5 py-2.5 text-sm font-semibold text-red-400 transition hover:border-red-500/40 hover:bg-red-500/15"
            >
              Sign out
            </button>
          </div>
        </section>

        <p className="pb-3 text-center text-xs text-slate-600">
          Flow · Account settings
        </p>
      </div>
    </main>
  );
}
