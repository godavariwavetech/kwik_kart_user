import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  ImageBackground,
  Keyboard,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import CodeInput from '../../../../components/ui/CodeInput';
import { showToast } from '../../toast';
import * as authApi from '../../../../api/endpoints/auth';
import { verifyOtp } from '../../../../store/slices/authSlice';

const COLORS = {
  primaryGreen: '#2E9E47',
  textDark: '#1E2530',
  textMuted: '#687385',
  border: '#E8ECF2',
  inputBg: '#FFFFFF',
  cardShadow: '#000000',
  linkGreen: '#2E9E47',
  iconBgGreen: '#EAF7EE',
};

const MOBILE_RE = /^[6-9]\d{9}$/;
// Backend issues a 4-digit code and rejects anything else (authCtrl.verifyOtp /^\d{4}$/) —
// same constant OtpVerifyScreen.jsx uses.
const OTP_LENGTH = 4;
const RESEND_SECONDS = 30;

export default function LoginScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const authStatus = useSelector((s) => s.auth.status);
  const [step, setStep] = useState('phone'); // 'phone' | 'otp'
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendWait, setResendWait] = useState(0);
  const resendTimer = useRef(null);

  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => () => clearInterval(resendTimer.current), []);

  // Content is centered normally; pin it to the top while the keyboard is up.
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const startResendTimer = () => {
    clearInterval(resendTimer.current);
    setResendWait(RESEND_SECONDS);
    resendTimer.current = setInterval(() => {
      setResendWait((w) => {
        if (w <= 1) {
          clearInterval(resendTimer.current);
          return 0;
        }
        return w - 1;
      });
    }, 1000);
  };

  const sendOtp = async () => {
    if (!MOBILE_RE.test(phoneNumber)) return showToast('Enter a valid 10-digit mobile number');
    setBusy(true);
    try {
      await authApi.sendOtp(phoneNumber);
      setOtp('');
      setStep('otp');
      startResendTimer();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    if (resendWait > 0) return;
    try {
      await authApi.sendOtp(phoneNumber);
      startResendTimer();
      showToast(`OTP sent to +91 ${phoneNumber}`);
    } catch (e) {
      showToast(e.message);
    }
  };

  const verify = async () => {
    if (!/^\d{4}$/.test(otp)) return showToast('Enter the 4-digit OTP');
    const action = await dispatch(verifyOtp({ mobile: phoneNumber, otp }));
    if (action.meta.requestStatus === 'rejected') showToast(action.payload);
    // On success RootNavigator swaps automatically (token in store).
  };

  const changeNumber = () => {
    clearInterval(resendTimer.current);
    setStep('phone');
    setOtp('');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ImageBackground
        source={require('../../../../assets/loginbg.png')}
        style={styles.backgroundImage}
        resizeMode="cover"
      >
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.keyboardView}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/* Language Selector Header */}
           

            <ScrollView
              contentContainerStyle={[
                styles.scrollContent,
                keyboardOpen && styles.scrollContentKeyboard,
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Brand Logo & Tagline */}
              <View style={styles.brandContainer}>
                <View style={styles.brandTitleRow}>
                  <Text style={[styles.brandLetter, { color: '#2E9E47' }]}>Kwik</Text>
                  <Text style={[styles.brandLetter, { color: '#FF9800' }]}> Kart</Text>
                </View>
                <Text style={styles.brandSubtitle}>
                  Groceries   |   Essentials   |   Delivered
                </Text>
              </View>

              {/* Headings */}
              <View style={styles.headingContainer}>
                <Text style={styles.mainHeading}>Welcome to Kwik Kart</Text>
                <Text style={styles.subHeading}>Everyday shopping, delivered fast.</Text>
              </View>

              {/* Service Modules: Only Super Mart */}
              <View style={styles.modulesContainer}>
                <View style={styles.moduleItem}>
                  <View style={styles.iconCircle}>
                    <MaterialCommunityIcons
                      name="cart-outline"
                      size={28}
                      color={COLORS.primaryGreen}
                    />
                  </View>
                  <Text style={styles.moduleLabel}>Kwik Kart</Text>
                </View>
              </View>

              {step === 'phone' ? (
                <>
                  {/* Mobile Input Field */}
                  <View style={styles.inputWrapper}>
                    <TouchableOpacity style={styles.countryPicker} activeOpacity={0.7}>
                      <Text style={styles.flagText}>🇮🇳</Text>
                      <Text style={styles.countryCode}>+91</Text>
                     
                    </TouchableOpacity>

                    <View style={styles.inputDivider} />

                    <TextInput
                      style={styles.mobileInput}
                      placeholder="Enter your mobile number"
                      placeholderTextColor="#9AA4B2"
                      keyboardType="phone-pad"
                      maxLength={10}
                      value={phoneNumber}
                      onChangeText={(v) => setPhoneNumber(v.replace(/\D/g, '').slice(0, 10))}
                    />
                  </View>

                  {/* Send OTP CTA */}
                  <TouchableOpacity
                    style={[styles.sendOtpBtn, busy && { opacity: 0.7 }]}
                    activeOpacity={0.85}
                    onPress={sendOtp}
                    disabled={busy}
                  >
                    <Text style={styles.sendOtpText}>{busy ? 'Sending...' : 'Send OTP'}</Text>
                    <Icon name="arrow-forward" size={18} color="#FFFFFF" style={styles.btnArrow} />
                  </TouchableOpacity>

                  {/* Legal Disclaimer */}
                  <View style={styles.disclaimerContainer}>
                    <Text style={styles.disclaimerText}>
                      By continuing, you agree to our
                    </Text>
                    <View style={styles.legalLinksRow}>
                      <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('Info', { page: 'terms' })}>
                        <Text style={styles.legalLink}>Terms of Service</Text>
                      </TouchableOpacity>
                      <Text style={styles.disclaimerText}> and </Text>
                      <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('Info', { page: 'privacy' })}>
                        <Text style={styles.legalLink}>Privacy Policy</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Register Callout */}
                  {/* <View style={styles.registerRow}>
                    <Text style={styles.accountText}>Don't have an account? </Text>
                    <TouchableOpacity activeOpacity={0.7}>
                      <Text style={styles.createAccountLink}>Create Account</Text>
                    </TouchableOpacity>
                  </View> */}
                </>
              ) : (
                <>
                  {/* OTP Verification — same screen, no separate route (client, 2026-09-25) */}
                  <View style={styles.otpHintRow}>
                    <Text style={styles.otpHintText}>
                      Enter the 4-digit code sent to{' '}
                      <Text style={styles.otpHintBold}>+91 {phoneNumber}</Text>
                    </Text>
                    <TouchableOpacity onPress={changeNumber} activeOpacity={0.7}>
                      <Text style={styles.changeNumberLink}>Change</Text>
                    </TouchableOpacity>
                  </View>

                  <CodeInput
                    length={OTP_LENGTH}
                    value={otp}
                    onChange={setOtp}
                    sanitize={(v) => v.replace(/\D/g, '')}
                    keyboardType="number-pad"
                    style={styles.otpRow}
                    renderCell={({ index, char, filled, active }) => (
                      <View
                        key={index}
                        style={[
                          styles.otpCell,
                          filled && styles.otpCellFilled,
                          active && styles.otpCellActive,
                        ]}
                      >
                        <Text style={styles.otpDigit}>{char}</Text>
                      </View>
                    )}
                  />

                  <Text style={styles.demoHint}>Demo version: enter any 4-digit code (e.g. 1234)</Text>

                  <View style={styles.resendRow}>
                    <Text style={styles.resendMuted}>Didn't receive the code? </Text>
                    {resendWait > 0 ? (
                      <Text style={styles.resendMuted}>Resend in {resendWait}s</Text>
                    ) : (
                      <TouchableOpacity onPress={resendOtp} activeOpacity={0.7}>
                        <Text style={styles.resendLink}>Resend OTP</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <TouchableOpacity
                    style={[styles.sendOtpBtn, authStatus === 'loading' && { opacity: 0.7 }]}
                    activeOpacity={0.85}
                    onPress={verify}
                    disabled={authStatus === 'loading'}
                  >
                    <Text style={styles.sendOtpText}>
                      {authStatus === 'loading' ? 'Verifying...' : 'Verify OTP'}
                    </Text>
                    <Icon name="arrow-forward" size={18} color="#FFFFFF" style={styles.btnArrow} />
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  safeArea: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  langSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  langText: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
  },
  chevron: {
    marginLeft: 4,
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
    alignItems: 'center',
  },
  scrollContentKeyboard: {
    justifyContent: 'flex-start',
  },

  // Brand Header
  demoHint: { textAlign: 'center', fontSize: 12, color: '#687385', marginTop: 10 },
  brandContainer: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLetter: {
    fontSize: 46,
    fontWeight: '900',
    letterSpacing: -1,
  },
  brandSubtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 4,
    fontWeight: '500',
    letterSpacing: 0.5,
  },

  // Headings
  headingContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  mainHeading: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textDark,
    marginBottom: 6,
  },
  subHeading: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '400',
  },

  // Super Mart Module
  modulesContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  moduleItem: {
    alignItems: 'center',
  },
  iconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.iconBgGreen,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D4EED8',
    elevation: 2,
    shadowColor: COLORS.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  moduleLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textDark,
    marginTop: 8,
  },

  // Mobile Input Card
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 52,
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    elevation: 1,
    shadowColor: COLORS.cardShadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    marginBottom: 16,
  },
  countryPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  flagText: {
    fontSize: 18,
    marginRight: 6,
  },
  countryCode: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textDark,
    marginRight: 4,
  },
  inputDivider: {
    width: 1,
    height: 24,
    backgroundColor: COLORS.border,
    marginRight: 10,
  },
  mobileInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textDark,
    padding: 0,
  },

  // Primary Button
  sendOtpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 50,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 25,
    elevation: 3,
    shadowColor: COLORS.primaryGreen,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    marginBottom: 20,
  },
  sendOtpText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnArrow: {
    marginLeft: 8,
  },

  // Terms and Privacy
  disclaimerContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  disclaimerText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  legalLink: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.linkGreen,
  },

  // OTP Step
  otpHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  otpHintText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 19,
  },
  otpHintBold: {
    color: COLORS.textDark,
    fontWeight: '700',
  },
  changeNumberLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.linkGreen,
    marginLeft: 12,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 14,
  },
  otpCell: {
    width: 55,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.inputBg,
  },
  otpCellFilled: {
    borderColor: COLORS.primaryGreen,
    backgroundColor: COLORS.iconBgGreen,
  },
  otpCellActive: {
    borderColor: COLORS.primaryGreen,
  },
  otpDigit: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  resendMuted: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  resendLink: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.linkGreen,
  },

  // Create Account Row
  registerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  accountText: {
    fontSize: 12,
    color: COLORS.textDark,
  },
  createAccountLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.linkGreen,
  },
});