import { Ionicons } from '@expo/vector-icons';
import { AppIcon } from '@/components/ui/app-icon';
import Slider from '@react-native-community/slider';
import { confirmResetPassword, confirmSignUp, getCurrentUser, resendSignUpCode, resetPassword, signIn, signOut, signUp } from 'aws-amplify/auth';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PressableScale } from '../../components/ui/pressable-scale';
import { Atmosphere } from '../../components/ui/atmosphere';
import { CoogFitMark } from '@/components/brand/coogfit-mark';
import { fontSport, fontTitle, typeSize, typeLine } from '@/constants/typography';
import { useTabScreenPadding } from '@/hooks/use-tab-screen-padding';
import { useTabScrollToTop } from '@/hooks/use-tab-scroll-to-top';
import Constants from 'expo-constants';
import { impactHaptic, tapHaptic } from '../../utils/haptics';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkouts } from '@/context/WorkoutContext';
import { persistProfilePhotoUri } from '../../utils/profile-photo';
import awsconfig from '../../aws-exports';
import {
  areNotificationPermissionsGranted,
  formatNotificationSchedule,
  getNotificationPreferences,
  hasAnyNotificationTypeEnabled,
  NOTIFICATION_CATALOG,
  NOTIFICATION_SECTIONS,
  NOTIFICATION_TIME_PRESETS,
  NotificationPreferences,
  NotificationTypeId,
  openNotificationSettings,
  requestNotificationAccess,
  setNotificationTypeEnabled,
  setNotificationTypeTime,
  syncNotificationScheduleFromStorage,
} from '../../utils/push-notifications';


export default function SettingsScreen() {
  const {
    weeklyGoal,
    setWeeklyGoal,
    unit,
    setUnit,
    workouts,
    themeMode,
    setThemeMode,
    theme,
    badges,
    profilePhoto,
    setProfilePhoto,
    currentOwner,
    athleteProfile,
    setAthleteProfile,
    isSignedIn,
    cloudSyncStatus,
    cloudSyncMessage,
  } = useWorkouts();
  const styles = makeStyles(theme);
  const screenPadding = useTabScreenPadding();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const scrollRef = useRef<ScrollView>(null);
  useTabScrollToTop(scrollRef);
  const weeklyGoalCardY = useRef(0);
  const [goalDraft, setGoalDraft] = useState<number>(weeklyGoal);
  const [profileImageBroken, setProfileImageBroken] = useState(false);
  const [authMode, setAuthMode] = useState<'signup' | 'confirm' | 'signin' | 'reset' | 'resetConfirm'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState(athleteProfile.name);
  const [editingDisplayName, setEditingDisplayName] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences | null>(null);
  const [notifPermission, setNotifPermission] = useState(false);
  const [pendingNotifEnable, setPendingNotifEnable] = useState(false);
  const [expandedNotifIds, setExpandedNotifIds] = useState<Partial<Record<NotificationTypeId, boolean>>>({});

  function toggleNotifExpanded(typeId: NotificationTypeId) {
    tapHaptic();
    setExpandedNotifIds((prev) => ({ ...prev, [typeId]: !prev[typeId] }));
  }

  function ensureAuthReady() {
    const cognito = (awsconfig as any)?.Auth?.Cognito;
    const poolId = String(cognito?.userPoolId || '');
    const clientId = String(cognito?.userPoolClientId || '');

    if (!poolId || !clientId || poolId.includes('PASTE_') || clientId.includes('PASTE_')) {
      Alert.alert(
        'Cloud account setup needed',
        'Your AWS Cognito User Pool ID and App Client ID are missing in aws-exports.ts. Paste your real values there, then restart Expo.'
      );
      return false;
    }

    return true;
  }

  function cleanAuthError(error: any) {
    console.log('FULL AUTH ERROR:', error?.name, error?.message, JSON.stringify(error, null, 2));
    const message = error?.message || error?.name || String(error);
    if (message.toLowerCase().includes('network')) {
      return 'Network request failed. Make sure you are online and your Cognito app client has no client secret.';
    }
    if (message.toLowerCase().includes('unknown')) {
      return 'Cognito rejected the request. Make sure the email/password are correct and USER_PASSWORD_AUTH is enabled on the Cognito app client.';
    }
    return message;
  }

  useEffect(() => {
    getCurrentUser()
      .then((user) => setAuthUserEmail(user.signInDetails?.loginId || user.username))
      .catch(() => setAuthUserEmail(null));
  }, []);

  useFocusEffect(
    useCallback(() => {
      getCurrentUser()
        .then((user) => setAuthUserEmail(user.signInDetails?.loginId || user.username))
        .catch(() => setAuthUserEmail(null));
    }, []),
  );

  useEffect(() => {
    setGoalDraft(weeklyGoal);
  }, [weeklyGoal]);

  useEffect(() => {
    setProfileImageBroken(false);
  }, [profilePhoto]);

  useEffect(() => {
    setDisplayNameDraft(athleteProfile.name);
  }, [athleteProfile.name]);

  const refreshNotifications = useCallback(async () => {
    const [prefs, granted] = await Promise.all([
      getNotificationPreferences(),
      areNotificationPermissionsGranted(),
    ]);
    setNotifPrefs(prefs);
    setNotifPermission(granted);

    if (granted && hasAnyNotificationTypeEnabled(prefs)) {
      await syncNotificationScheduleFromStorage();
      setPendingNotifEnable(false);
    }
  }, []);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  useFocusEffect(
    useCallback(() => {
      refreshNotifications();
    }, [refreshNotifications]),
  );

  async function ensureNotificationPermission() {
    tapHaptic();
    const granted = await areNotificationPermissionsGranted();
    if (granted) {
      setNotifPermission(true);
      setPendingNotifEnable(false);
      return true;
    }

    const ok = await requestNotificationAccess();
    if (ok) {
      setNotifPermission(true);
      setPendingNotifEnable(false);
      impactHaptic();
      return true;
    }

    setPendingNotifEnable(true);
    await openNotificationSettings();
    return false;
  }

  async function toggleNotificationType(typeId: NotificationTypeId) {
    tapHaptic();
    if (!notifPrefs) return;

    const currentlyEnabled = notifPrefs.types[typeId]?.enabled;
    if (!currentlyEnabled) {
      const permitted = notifPermission || (await ensureNotificationPermission());
      if (!permitted) return;
    }

    const { prefs, scheduled } = await setNotificationTypeEnabled(typeId, !currentlyEnabled);
    setNotifPrefs(prefs);

    if (!currentlyEnabled) {
      setExpandedNotifIds((prev) => ({ ...prev, [typeId]: true }));
    }

    if (!currentlyEnabled && scheduled) {
      impactHaptic();
    } else if (!currentlyEnabled && !scheduled) {
      setPendingNotifEnable(true);
      await openNotificationSettings();
    }
  }

  async function pickNotificationTime(typeId: NotificationTypeId, hour: number, minute: number) {
    tapHaptic();
    const { prefs, scheduled } = await setNotificationTypeTime(typeId, hour, minute);
    setNotifPrefs(prefs);
    if (prefs.types[typeId].enabled && !scheduled) {
      setPendingNotifEnable(true);
      await openNotificationSettings();
    } else {
      impactHaptic();
    }
  }

  const activeNotificationCount =
    notifPrefs && notifPermission
      ? NOTIFICATION_CATALOG.filter((entry) => notifPrefs.types[entry.id]?.enabled).length
      : 0;

  function handleSaveDisplayName() {
    const name = displayNameDraft.trim();
    if (!name) {
      Alert.alert('Display name', 'Enter the name you want on your profile and leaderboard.');
      return;
    }
    setAthleteProfile({ ...athleteProfile, name });
    setEditingDisplayName(false);
    impactHaptic();
  }

  useFocusEffect(
    useCallback(() => {
      if (focus !== 'weeklyGoal') return;
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({ y: Math.max(0, weeklyGoalCardY.current - 20), animated: true });
      }, 150);
      return () => clearTimeout(timer);
    }, [focus]),
  );

  async function handleSignup() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) { Alert.alert('Missing info', 'Enter an email and password first.'); return; }
    if (!ensureAuthReady()) return;
    try {
      await signUp({ username: email, password: authPassword, options: { userAttributes: { email } } });
      impactHaptic();
      Alert.alert('Check your email', 'Enter the verification code we sent to finish creating your CoogFit account.');
      setAuthMode('confirm');
    } catch (error: any) {
      Alert.alert('Signup failed', cleanAuthError(error));
    }
  }


  async function handleResendVerificationCode() {
    const email = authEmail.trim().toLowerCase();
    if (!email) { Alert.alert('Enter email', 'Type your email first so we know where to send the verification code.'); return; }
    if (!ensureAuthReady()) return;
    try {
      await resendSignUpCode({ username: email });
      impactHaptic();
      Alert.alert('Verification email sent', 'Check your inbox for the CoogFit verification code.');
      setAuthMode('confirm');
    } catch (error: any) {
      Alert.alert('Could not send code', cleanAuthError(error));
    }
  }

  async function handleConfirmSignup() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authCode.trim()) { Alert.alert('Missing code', 'Enter the verification code from your email.'); return; }
    if (!ensureAuthReady()) return;
    try {
      await confirmSignUp({ username: email, confirmationCode: authCode.trim() });
      impactHaptic();
      Alert.alert('Account confirmed', 'Now sign in with your email and password.');
      setAuthMode('signin');
      setAuthCode('');
    } catch (error: any) {
      Alert.alert('Verification failed', cleanAuthError(error));
    }
  }

  async function handleSignin() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) { Alert.alert('Missing info', 'Enter your email and password.'); return; }
    if (!ensureAuthReady()) return;
    try {
      const result = await signIn({
        username: email,
        password: authPassword,
        options: { authFlowType: 'USER_PASSWORD_AUTH' },
      });
      console.log('Signin success:', JSON.stringify(result, null, 2));
      impactHaptic();
      setAuthUserEmail(email);
      Alert.alert('Signed in', 'Your CoogFit account is active.');
    } catch (error: any) {
      Alert.alert('Signin failed', cleanAuthError(error));
    }
  }

  async function handleSignout() {
    try {
      await signOut();
      tapHaptic();
      setAuthUserEmail(null);
      setAuthMode('signin');
      Alert.alert('Signed out', 'You are signed out of CoogFit.');
    } catch (error: any) {
      Alert.alert('Signout failed', error?.message || String(error));
    }
  }

  async function handleRequestPasswordReset() {
    const email = authEmail.trim().toLowerCase();
    if (!email) { Alert.alert('Enter email', 'Type your email first so we know where to send the reset code.'); return; }
    if (!ensureAuthReady()) return;
    try {
      await resetPassword({ username: email });
      impactHaptic();
      Alert.alert('Check your email', 'Enter the reset code and your new password.');
      setAuthMode('resetConfirm');
    } catch (error: any) {
      Alert.alert('Reset failed', cleanAuthError(error));
    }
  }

  async function handleConfirmPasswordReset() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authCode.trim() || !newPassword) { Alert.alert('Missing info', 'Enter email, reset code, and a new password.'); return; }
    if (!ensureAuthReady()) return;
    try {
      await confirmResetPassword({ username: email, confirmationCode: authCode.trim(), newPassword });
      impactHaptic();
      Alert.alert('Password updated', 'You can now sign in with your new password.');
      setAuthMode('signin');
      setAuthCode('');
      setAuthPassword('');
      setNewPassword('');
    } catch (error: any) {
      Alert.alert('Reset failed', cleanAuthError(error));
    }
  }


  async function pickProfilePhoto() {
    tapHaptic();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.length > 0) {
      try {
        const persisted = await persistProfilePhotoUri(currentOwner, result.assets[0].uri);
        setProfilePhoto(persisted);
      } catch (error) {
        console.warn('[CoogFit] Could not save profile photo:', error);
        Alert.alert('Photo error', 'Could not save that photo. Try picking it again.');
      }
    }
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: screenPadding.top, paddingBottom: screenPadding.bottom }]}
      showsVerticalScrollIndicator={false}
    >
      <View pointerEvents="none" style={styles.backdrop}>
        <Atmosphere variant={theme.mode === 'dark' ? 'dark' : 'light'} />
      </View>
      <Text style={styles.label}>PREFERENCES</Text>
      <Text style={styles.title}>Settings</Text>

      <View style={styles.profileCard}>
        <TouchableOpacity style={styles.logoBox} onPress={pickProfilePhoto}>
          {profilePhoto && !profileImageBroken ? (
            <Image
              source={{ uri: profilePhoto }}
              style={styles.profileImage}
              onError={() => setProfileImageBroken(true)}
            />
          ) : (
            <CoogFitMark size={44} />
          )}
          <View style={styles.cameraBadge}><AppIcon name="camera" size={13} color="white" weight="semibold" /></View>
        </TouchableOpacity>
        <View style={styles.profileText}>
          <Text style={styles.name}>{athleteProfile.name || authUserEmail || 'CoogFit Athlete'}</Text>
          <Text style={styles.email}>University of Houston • CoogFit</Text>
          <View style={styles.proPill}><Text style={styles.proText}>{profilePhoto ? 'Profile Photo Set' : 'Tap Avatar To Upload'}</Text></View>
        </View>
      </View>
      <View style={styles.accountCard}>
        <View style={styles.accountHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>COOGFIT ACCOUNT</Text>
            <Text style={styles.accountTitle}>
              {authUserEmail
                ? athleteProfile.name.trim() || 'Your Account'
                : authMode === 'signup'
                  ? 'Create Your Account'
                  : authMode === 'confirm'
                    ? 'Verify Your Email'
                    : authMode === 'reset' || authMode === 'resetConfirm'
                      ? 'Reset Password'
                      : 'Sign In'}
            </Text>
          </View>
          <View style={[styles.accountStatusPill, authUserEmail && styles.accountStatusActive]}>
            <Text style={[styles.accountStatusText, authUserEmail && styles.accountStatusTextActive]}>{authUserEmail ? 'SIGNED IN' : 'OFFLINE'}</Text>
          </View>
        </View>

        {authUserEmail ? (
          <View style={styles.accountActions}>
            <Text style={styles.accountEmail}>{authUserEmail}</Text>
            {!isSignedIn ? (
              <Text style={styles.syncWarning}>Linking Your Workout Data…</Text>
            ) : null}
            {cloudSyncStatus === 'syncing' ? (
              <Text style={styles.syncStatus}>Saving…</Text>
            ) : cloudSyncStatus === 'error' ? (
              <Text style={styles.syncStatus}>{cloudSyncMessage || 'Save Failed'}</Text>
            ) : null}
            {editingDisplayName ? (
              <>
                <TextInput
                  style={styles.authInput}
                  placeholder="Display Name"
                  placeholderTextColor={theme.muted}
                  value={displayNameDraft}
                  onChangeText={setDisplayNameDraft}
                  autoCapitalize="words"
                  autoFocus
                />
                <PressableScale style={styles.primaryAccountButton} onPress={handleSaveDisplayName}>
                  <Text style={styles.primaryAccountButtonText}>SAVE DISPLAY NAME</Text>
                </PressableScale>
                <TouchableOpacity
                  style={styles.nameEditCancel}
                  onPress={() => {
                    tapHaptic();
                    setDisplayNameDraft(athleteProfile.name);
                    setEditingDisplayName(false);
                  }}
                >
                  <Text style={styles.accountLink}>Cancel</Text>
                </TouchableOpacity>
              </>
            ) : (
              <PressableScale
                style={styles.secondaryButton}
                onPress={() => {
                  tapHaptic();
                  setDisplayNameDraft(athleteProfile.name);
                  setEditingDisplayName(true);
                }}
              >
                <Text style={styles.secondaryButtonText}>CHANGE DISPLAY NAME</Text>
              </PressableScale>
            )}
            <PressableScale style={[styles.primaryAccountButton, styles.signOutButton]} onPress={handleSignout}>
              <Text style={styles.primaryAccountButtonText}>SIGN OUT</Text>
            </PressableScale>
          </View>
        ) : (
          <View style={styles.accountActions}>
            <TextInput style={styles.authInput} placeholder="Email" placeholderTextColor={theme.muted} value={authEmail} onChangeText={setAuthEmail} autoCapitalize="none" keyboardType="email-address" />
            {(authMode === 'signup' || authMode === 'signin') && <View style={styles.authInputWrap}><TextInput style={styles.authInputInline} placeholder="Password" placeholderTextColor={theme.muted} value={authPassword} onChangeText={setAuthPassword} secureTextEntry={!showPassword} /><TouchableOpacity style={styles.eyeButton} onPress={() => setShowPassword((value) => !value)}><Ionicons name={showPassword ? 'eye-off' : 'eye'} size={20} color={theme.red} /></TouchableOpacity></View>}
            {authMode === 'confirm' && <TextInput style={styles.authInput} placeholder="Verification Code" placeholderTextColor={theme.muted} value={authCode} onChangeText={setAuthCode} keyboardType="number-pad" />}
            {authMode === 'resetConfirm' && (
              <>
                <TextInput style={styles.authInput} placeholder="Reset Code" placeholderTextColor={theme.muted} value={authCode} onChangeText={setAuthCode} keyboardType="number-pad" />
                <View style={styles.authInputWrap}><TextInput style={styles.authInputInline} placeholder="New Password" placeholderTextColor={theme.muted} value={newPassword} onChangeText={setNewPassword} secureTextEntry={!showNewPassword} /><TouchableOpacity style={styles.eyeButton} onPress={() => setShowNewPassword((value) => !value)}><Ionicons name={showNewPassword ? 'eye-off' : 'eye'} size={20} color={theme.red} /></TouchableOpacity></View>
              </>
            )}
            <PressableScale style={styles.primaryAccountButton} onPress={authMode === 'signup' ? handleSignup : authMode === 'confirm' ? handleConfirmSignup : authMode === 'reset' ? handleRequestPasswordReset : authMode === 'resetConfirm' ? handleConfirmPasswordReset : handleSignin}>
              <Text style={styles.primaryAccountButtonText}>{authMode === 'signup' ? 'CREATE ACCOUNT' : authMode === 'confirm' ? 'VERIFY CODE' : authMode === 'reset' ? 'SEND RESET CODE' : authMode === 'resetConfirm' ? 'UPDATE PASSWORD' : 'SIGN IN'}</Text>
            </PressableScale>
            {authMode === 'confirm' && (
              <TouchableOpacity style={styles.secondaryButton} onPress={handleResendVerificationCode}>
                <Text style={styles.secondaryButtonText}>SEND VERIFICATION EMAIL</Text>
              </TouchableOpacity>
            )}
            <View style={styles.accountLinksRow}>
              <TouchableOpacity onPress={() => { tapHaptic(); setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); }}>
                <Text style={styles.accountLink}>{authMode === 'signin' ? 'Create Account' : 'Sign In Instead'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { tapHaptic(); setAuthMode('reset'); }}>
                <Text style={styles.accountLink}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>
            {authMode !== 'confirm' && authMode !== 'reset' && authMode !== 'resetConfirm' && (
              <TouchableOpacity style={styles.secondaryButton} onPress={handleResendVerificationCode}>
                <Text style={styles.secondaryButtonText}>SEND VERIFICATION EMAIL</Text>
              </TouchableOpacity>
            )}
            {authMode !== 'confirm' && <TouchableOpacity onPress={() => { tapHaptic(); setAuthMode('confirm'); }}><Text style={styles.accountLinkCentered}>Enter Verification Code</Text></TouchableOpacity>}
          </View>
        )}
      </View>


      <View
        style={[styles.card, focus === 'weeklyGoal' && styles.goalCardFocused]}
        onLayout={(event) => { weeklyGoalCardY.current = event.nativeEvent.layout.y; }}
      >
        <Text style={styles.cardTitle}>WEEKLY WORKOUT GOAL</Text>
        <Text style={styles.cardSub}>Choose How Many Days You Want To Train.</Text>
        <View style={styles.goalValueRow}>
          <Text style={styles.goalText}>{Math.round(goalDraft)}</Text>
          <Text style={styles.goalUnit}>Days / Week</Text>
        </View>
        <View style={styles.goalSliderWrap}>
          <View style={styles.goalSliderArea}>
            <View style={styles.goalTrack}>
              <View style={[styles.goalTrackFill, { flex: Math.max(0, Math.min(1, (goalDraft - 1) / 6)) }]} />
              <View style={{ flex: Math.max(0, Math.min(1, 1 - (goalDraft - 1) / 6)) }} />
            </View>
            <Slider
              minimumValue={1}
              maximumValue={7}
              step={1}
              value={goalDraft}
              onValueChange={(value) => setGoalDraft(value)}
              onSlidingComplete={(value) => {
                const next = Math.max(1, Math.min(7, Math.round(value)));
                tapHaptic();
                setGoalDraft(next);
                setWeeklyGoal(next);
              }}
              minimumTrackTintColor="transparent"
              maximumTrackTintColor="transparent"
              thumbTintColor={theme.red}
              style={styles.goalSlider}
            />
          </View>
          <View style={styles.goalTicks}>
            {[1, 2, 3, 4, 5, 6, 7].map((day) => {
              const active = Math.round(goalDraft) === day;
              return (
                <TouchableOpacity
                  key={day}
                  style={styles.goalTickSlot}
                  onPress={() => {
                    tapHaptic();
                    setGoalDraft(day);
                    setWeeklyGoal(day);
                  }}
                >
                  <View style={[styles.goalTick, active && styles.goalTickActive]} />
                  <Text style={[styles.goalTickLabel, active && styles.goalTickLabelActive]}>{day}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>DISTANCE UNIT</Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity style={[styles.toggleButton, unit === 'miles' && styles.toggleActive]} onPress={() => { tapHaptic(); setUnit('miles'); }}>
            <Text style={[styles.toggleText, unit === 'miles' && styles.toggleTextActive]}>Miles</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.toggleButton, unit === 'km' && styles.toggleActive]} onPress={() => { tapHaptic(); setUnit('km'); }}>
            <Text style={[styles.toggleText, unit === 'km' && styles.toggleTextActive]}>Kilometers</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>APP EXPERIENCE</Text>
        <SettingRow styles={styles} title="Haptic Feedback" subtitle="Small Taps When You Press Buttons" enabled />
        <TouchableOpacity style={styles.settingRow} onPress={() => { tapHaptic(); setThemeMode(themeMode === 'cream' ? 'dark' : 'cream'); }}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Theme Mode</Text>
            <Text style={styles.settingSubtitle}>{themeMode === 'cream' ? 'Cream Theme Active — Tap For Dark Mode' : 'Dark Theme Active — Tap For Cream Mode'}</Text>
          </View>
          <View style={[styles.switch, themeMode === 'dark' && styles.switchActive]}><View style={[styles.switchDot, themeMode === 'dark' && styles.switchDotActive]} /></View>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>NOTIFICATIONS</Text>
        <Text style={styles.notifIntro}>
          Tap + To Set Time, Switch To Enable. Scroll For All Alert Types.
        </Text>

        <TouchableOpacity style={styles.settingRow} onPress={ensureNotificationPermission}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Allow Notifications</Text>
            <Text style={styles.settingSubtitle}>
              {notifPermission
                ? activeNotificationCount > 0
                  ? `${activeNotificationCount} Alert Type${activeNotificationCount === 1 ? '' : 's'} Active`
                  : 'Permission On — Pick Alert Types Below'
                : pendingNotifEnable
                  ? 'Turn On Notifications In Settings, Then Return Here'
                  : 'Required — Tap To Allow Or Open Settings'}
            </Text>
          </View>
          <View style={[styles.switch, notifPermission && styles.switchActive]}>
            <View style={[styles.switchDot, notifPermission && styles.switchDotActive]} />
          </View>
        </TouchableOpacity>

        {notifPrefs && (
          <ScrollView
            style={styles.notifListScroll}
            contentContainerStyle={styles.notifListContent}
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            {NOTIFICATION_SECTIONS.map((section) => {
              const entries = NOTIFICATION_CATALOG.filter((entry) => entry.category === section.id);
              if (!entries.length) return null;

              return (
                <View key={section.id} style={styles.notifSection}>
                  <Text style={styles.notifSectionTitle}>{section.title}</Text>
                  {entries.map((entry) => {
                    const config = notifPrefs.types[entry.id];
                    const enabled = Boolean(config?.enabled);
                    const expanded = Boolean(expandedNotifIds[entry.id]);
                    const scheduleLabel = formatNotificationSchedule(entry, config);
                    const timeMatchesPreset = (hour: number, minute: number) =>
                      config.hour === hour && config.minute === minute;

                    return (
                      <View key={entry.id} style={styles.notifTypeBlock}>
                        <View style={styles.notifCompactRow}>
                          <View style={styles.notifCompactCopy}>
                            <Text style={styles.notifCompactTitle} numberOfLines={1}>
                              {entry.title}
                            </Text>
                            <Text style={styles.notifCompactMeta} numberOfLines={1}>
                              {enabled ? scheduleLabel : 'Off'}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.notifExpandBtn}
                            onPress={() => toggleNotifExpanded(entry.id)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons
                              name={expanded ? 'remove-circle-outline' : 'add-circle-outline'}
                              size={26}
                              color={expanded ? theme.red : theme.muted}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => toggleNotificationType(entry.id)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <View style={[styles.switch, styles.notifSwitch, enabled && styles.switchActive]}>
                              <View style={[styles.switchDot, enabled && styles.switchDotActive]} />
                            </View>
                          </TouchableOpacity>
                        </View>

                        {expanded && (
                          <View style={styles.notifExpandedPanel}>
                            <Text style={styles.notifExpandedDesc}>{entry.description}</Text>
                            <Text style={styles.notifTimeLabel}>Time</Text>
                            <ScrollView
                              horizontal
                              nestedScrollEnabled
                              showsHorizontalScrollIndicator={false}
                              style={styles.notifTimeScroll}
                              contentContainerStyle={styles.notifTimeChips}
                            >
                              {NOTIFICATION_TIME_PRESETS.map((preset) => {
                                const active = timeMatchesPreset(preset.hour, preset.minute);
                                return (
                                  <TouchableOpacity
                                    key={`${entry.id}-${preset.hour}-${preset.minute}`}
                                    style={[styles.notifTimeChip, active && styles.notifTimeChipActive]}
                                    onPress={() => pickNotificationTime(entry.id, preset.hour, preset.minute)}
                                  >
                                    <Text
                                      style={[styles.notifTimeChipText, active && styles.notifTimeChipTextActive]}
                                    >
                                      {preset.label}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>ACCOUNT STATS</Text>
        <InfoRow styles={styles} label="Saved Workouts" value={String(workouts.length)} />
        <InfoRow styles={styles} label="Badges Unlocked" value={`${badges.filter((badge) => badge.unlocked).length}/${badges.length}`} />
        <InfoRow styles={styles} label="Campus" value="University of Houston" />
        <InfoRow styles={styles} label="Version" value={appVersion} />
      </View>
    </ScrollView>
  );
}

function SettingRow({ title, subtitle, enabled, styles }: { title: string; subtitle: string; enabled: boolean; styles: any }) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSubtitle}>{subtitle}</Text>
      </View>
      <View style={[styles.switch, enabled && styles.switchActive]}><View style={[styles.switchDot, enabled && styles.switchDotActive]} /></View>
    </View>
  );
}

function InfoRow({ label, value, styles }: { label: string; value: string; styles: any }) {
  return <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>;
}

const makeStyles = (theme: any) => {
  return StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },

  container: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 20 },
  label: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 3, marginBottom: 10, textTransform: 'uppercase' },
  title: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(42), lineHeight: typeLine(46), fontWeight: '900', marginBottom: 22, textTransform: 'uppercase', letterSpacing: -1, textShadowColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.22)' : 'rgba(200,16,46,0.10)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 },
  profileCard: { borderTopRightRadius: 50, borderBottomLeftRadius: 42,  backgroundColor: theme.card2, borderRadius: 30, padding: 20, borderWidth: 1.25, borderColor: theme.border2, flexDirection: 'row', alignItems: 'center', marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.50 : 0.14, shadowRadius: 26, shadowOffset: { width: 0, height: 16 }, elevation: 9 },
  logoBox: { width: 66, height: 66, borderRadius: 22, backgroundColor: theme.field2, alignItems: 'center', justifyContent: 'center', marginRight: 16, overflow: 'hidden', borderWidth: 1.25, borderColor: theme.border2 },
  profileImage: { width: 66, height: 66, borderRadius: 22 },
  cameraBadge: { position: 'absolute', right: 4, bottom: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: theme.card2 },
  logo: { fontSize: typeSize(32) },
  profileText: { flex: 1 },
  name: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(21), fontWeight: '900' },
  email: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 4 },
  proPill: { alignSelf: 'flex-start', backgroundColor: theme.softRed, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, marginTop: 10 },
  proText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900' },
  card: { backgroundColor: theme.card2, borderRadius: 26, padding: 18, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.38 : 0.10, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 7 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  cardTitle: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 6 },
  cardSub: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700' },
  goalCardFocused: { borderColor: theme.red, borderWidth: 1.5 },
  goalValueRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 8, marginTop: 14, marginBottom: 6 },
  goalText: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(38), lineHeight: typeLine(40) },
  goalUnit: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  goalSliderWrap: { marginTop: 8 },
  goalSliderArea: { height: 40, justifyContent: 'center', marginBottom: 4 },
  goalTrack: { position: 'absolute', left: 0, right: 0, height: 10, borderRadius: 999, backgroundColor: theme.field2, borderWidth: 1, borderColor: theme.border2 || theme.border, overflow: 'hidden', flexDirection: 'row' },
  goalTrackFill: { backgroundColor: theme.red, borderRadius: 999 },
  goalSlider: { width: '100%', height: 40 },
  goalTicks: { flexDirection: 'row', marginTop: 4 },
  goalTickSlot: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4 },
  goalTick: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.field2, borderWidth: 1, borderColor: theme.border2 || theme.border },
  goalTickActive: { backgroundColor: theme.red, borderColor: theme.red },
  goalTickLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800' },
  goalTickLabelActive: { color: theme.red, fontWeight: '900' },
  toggleRow: { flexDirection: 'row', backgroundColor: theme.field2, padding: 6, borderRadius: 20, marginTop: 8, borderWidth: 1, borderColor: theme.border2 },
  toggleButton: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 16 },
  toggleActive: { backgroundColor: theme.red },
  toggleText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900' },
  toggleTextActive: { color: 'white' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: theme.border2 },
  settingCopy: { flex: 1, paddingRight: 12 },
  settingTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900' },
  settingSubtitle: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 4 },
  switch: { width: 48, height: 28, borderRadius: 14, backgroundColor: theme.field2, padding: 4, justifyContent: 'center', borderWidth: 1, borderColor: theme.border2 },
  switchActive: { backgroundColor: theme.red },
  switchDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: theme.muted },
  switchDotActive: { backgroundColor: 'white', transform: [{ translateX: 20 }] },
  notifIntro: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', lineHeight: typeLine(17), marginBottom: 10 },
  notifListScroll: {
    maxHeight: 280,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border2,
    backgroundColor: theme.field2,
  },
  notifListContent: { paddingBottom: 8 },
  notifSection: { paddingHorizontal: 10 },
  notifSectionTitle: {
    color: theme.mode === 'cream' ? theme.red : theme.muted,
    fontFamily: fontSport,
    fontSize: typeSize(10),
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 10,
    marginBottom: 2,
  },
  notifTypeBlock: { borderBottomWidth: 1, borderBottomColor: theme.border2 },
  notifCompactRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 6 },
  notifCompactCopy: { flex: 1, minWidth: 0, paddingRight: 4 },
  notifCompactTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(14), fontWeight: '900' },
  notifCompactMeta: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginTop: 2 },
  notifExpandBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  notifSwitch: { marginLeft: 2 },
  notifExpandedPanel: { paddingBottom: 10, paddingLeft: 2, gap: 6 },
  notifExpandedDesc: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', lineHeight: typeLine(17) },
  notifTimeRow: { paddingBottom: 14, gap: 8 },
  notifTimeLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' },
  notifTimeScroll: { marginHorizontal: -4 },
  notifTimeChips: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, paddingVertical: 2 },
  notifTimeChip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: theme.field2, borderWidth: 1, borderColor: theme.border2 },
  notifTimeChipActive: { backgroundColor: theme.red, borderColor: theme.red },
  notifTimeChipText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900' },
  notifTimeChipTextActive: { color: 'white' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: theme.border2 },
  infoLabel: { color: theme.muted, fontFamily: fontSport, fontWeight: '800' },
  infoValue: { color: theme.text, fontFamily: fontTitle, fontWeight: '900' },

  accountCard: { borderTopLeftRadius: 42, borderBottomRightRadius: 42,  backgroundColor: theme.card2, borderRadius: 26, padding: 18, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 8 },
  accountHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  accountTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(25), lineHeight: typeLine(28), fontWeight: '900', textTransform: 'uppercase' },
  accountSub: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(14), lineHeight: typeLine(20), fontWeight: '800', marginBottom: 8 },
  accountActions: { width: '100%', alignSelf: 'stretch', alignItems: 'stretch' },
  accountEmail: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  syncWarning: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), lineHeight: typeLine(18), fontWeight: '900', marginBottom: 8, textAlign: 'center' },
  syncStatus: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), lineHeight: typeLine(17), fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  signOutButton: { marginTop: 4 },
  nameEditCancel: { alignItems: 'center', marginTop: 8, marginBottom: 4, width: '100%' },
  accountStatusPill: { backgroundColor: theme.field2, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 10, borderWidth: 1.25, borderColor: theme.border2 },
  accountStatusActive: { backgroundColor: theme.red },
  accountStatusText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 1 },
  accountStatusTextActive: { color: 'white' },
  authInput: { backgroundColor: theme.field2, borderWidth: 1.25, borderColor: theme.border2, borderRadius: 17, padding: 14, color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(15), marginBottom: 10 },
  authInputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.field2, borderWidth: 1.25, borderColor: theme.border2, borderRadius: 17, marginBottom: 10 },
  authInputInline: { flex: 1, padding: 14, color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(15) },
  eyeButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  primaryAccountButton: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: theme.red,
    borderRadius: 18,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  primaryAccountButtonText: { color: 'white', fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, textAlign: 'center', width: '100%' },
  secondaryButton: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: theme.field2,
    borderWidth: 1.25,
    borderColor: theme.border2,
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  secondaryButtonText: { color: theme.text, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, textAlign: 'center', width: '100%' },
  accountLinksRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  accountLink: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(13) },
  accountLinkCentered: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(13), textAlign: 'center', marginTop: 12 },
});
};
