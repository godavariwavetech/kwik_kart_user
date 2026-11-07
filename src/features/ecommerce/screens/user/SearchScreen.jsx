import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  StatusBar,
  Keyboard,
  ActivityIndicator,
  Alert,
  PermissionsAndroid,
  Platform,
  ScrollView,
} from "react-native";
import Sound from "react-native-nitro-sound";
import { launchCamera, launchImageLibrary } from "react-native-image-picker";
// Sarvam voice search / handwriting scan hidden for now (2026-10-29): the key would ship in the
// APK. Not importing api/sarvam keeps SARVAM_API_KEY out of the bundle; the handlers below are
// unreachable until this import and the two header buttons come back.
// import { speechToText, documentToText } from "../../../../api/sarvam";
// Handwriting/image scan hidden again for the Play Store release (2026-11-07) -- re-enable later
// by restoring this import, the documentToText/translateText calls in runScan and the scan button.
// import { documentToText, translateText } from "../../../../api/sarvam";
import { parseVoiceProducts } from "../../voiceProducts";
import { productsFromDoc } from "../../docProducts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import { ECOM } from "../../palette";
import * as ecommerceApi from "../../../../api/endpoints/ecommerce";
import {
  getRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
} from "../../recentSearches";

// Flipkart-style search page: recent searches when the box is empty, live product-name
// suggestions while typing. Submitting (or tapping a row) saves the term and opens the results.
export default function SearchScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { orgId, orgName } = route?.params || {};
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const term = query.trim();

  useFocusEffect(
    useCallback(() => {
      getRecentSearches().then(setRecent);
    }, []),
  );

  useEffect(() => {
    if (!term) {
      setSuggestions([]);
      return undefined;
    }
    let stale = false;
    const t = setTimeout(() => {
      ecommerceApi
        .searchProducts({ q: term, limit: 8, org_id: orgId })
        .then((res) => {
          if (stale) return;
          // Distinct product names; two sellers of one product read as one suggestion.
          const names = [];
          res.data.products.forEach((p) => {
            if (!names.some((n) => n.toLowerCase() === p.name.toLowerCase())) names.push(p.name);
          });
          setSuggestions(names);
        })
        .catch(() => !stale && setSuggestions([]));
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [term, orgId]);

  const submit = async (value) => {
    const q = (value ?? query).trim();
    if (!q) return;
    Keyboard.dismiss();
    setRecent(await addRecentSearch(q));
    navigation.navigate("EcommerceCategory", { query: q, label: "Search", orgId, orgName });
  };

  // Voice search (Sarvam STT test): tap mic to record; it stops on a second tap or after
  // MAX_VOICE_MS, then the clip is transcribed into the search box.
  const MAX_VOICE_MS = 25000; // Sarvam's REST STT takes clips up to ~30s
  const [voice, setVoice] = useState("idle"); // idle | recording | busy
  const [voiceResult, setVoiceResult] = useState(null); // last raw Sarvam response (test aid)
  const voiceRef = useRef("idle");
  const voiceTimer = useRef(null);
  const setVoiceState = (v) => {
    voiceRef.current = v;
    setVoice(v);
  };

  const stopAndTranscribe = async () => {
    if (voiceRef.current !== "recording") return;
    clearTimeout(voiceTimer.current);
    setVoiceState("busy");
    try {
      const path = await Sound.stopRecorder();
      // const result = await speechToText(path);
      const result = { transcript: "", path }; // Sarvam off, see the import note above
      setVoiceResult(result);
      const text = (result.transcript || "").trim();
      if (text) setQuery(text);
      else Alert.alert("Voice search", "Didn't catch that. Please try again.");
    } catch (e) {
      Alert.alert("Voice search failed", e.message);
    }
    setVoiceState("idle");
  };

  const toggleVoice = async () => {
    if (voiceRef.current === "busy") return;
    if (voiceRef.current === "recording") {
      stopAndTranscribe();
      return;
    }
    if (Platform.OS === "android") {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
    try {
      Keyboard.dismiss();
      await Sound.startRecorder();
      setVoiceState("recording");
      voiceTimer.current = setTimeout(stopAndTranscribe, MAX_VOICE_MS);
    } catch (e) {
      Alert.alert("Voice search", `Couldn't start the mic: ${e.message}`);
    }
  };

  useEffect(() => () => {
    clearTimeout(voiceTimer.current);
    Sound.stopRecorder().catch(() => {});
  }, []);

  // Handwriting / document scan (Sarvam Document AI test): photo -> text -> product rows.
  const [docBusy, setDocBusy] = useState(null); // progress text while a scan runs
  const [docResult, setDocResult] = useState(null); // { text, markdown, status, jobId }

  // lang: the image's language for Sarvam Doc AI -- "en-IN", or "te-IN" for Telugu handwriting,
  // which is then translated to English (Sarvam Translate) so the product table reads in English.
  const runScan = async (fromCamera, lang = "en-IN") => {
    const opts = { mediaType: "photo", maxWidth: 2000, maxHeight: 2000, quality: 0.85 };
    if (fromCamera && Platform.OS === "android") {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
    const r = fromCamera ? await launchCamera(opts) : await launchImageLibrary(opts);
    const asset = r?.assets?.[0];
    if (r?.didCancel || !asset?.uri) {
      if (r?.errorMessage) Alert.alert("Scan", r.errorMessage);
      return;
    }
    setDocResult(null);
    setDocBusy("Uploading image…");
    try {
      // Sarvam off (2026-11-07) -- see the import note at the top.
      // const res = await documentToText(asset.uri, {
      //   language: lang,
      //   mime: asset.type || "image/jpeg",
      //   onStatus: setDocBusy,
      // });
      // let english = null;
      // if (lang !== "en-IN" && res.text.trim()) {
      //   setDocBusy("Translating to English…");
      //   english = await translateText(res.text, { source: lang, target: "en-IN" });
      // }
      // setDocResult({ ...res, lang, english });
      throw new Error("Scan is not available yet.");
    } catch (e) {
      Alert.alert("Scan failed", e.message);
    }
    setDocBusy(null);
  };

  const startScan = () => {
    if (docBusy) return;
    Keyboard.dismiss();
    // Language first (Android alerts take at most three buttons), then camera or gallery.
    const pickSource = (lang) =>
      Alert.alert("Scan handwriting", "Take a photo or pick one from the gallery.", [
        { text: "Cancel", style: "cancel" },
        { text: "Gallery", onPress: () => runScan(false, lang) },
        { text: "Camera", onPress: () => runScan(true, lang) },
      ]);
    Alert.alert("Language of the writing", "Telugu is read in Telugu and then translated to English.", [
      { text: "Cancel", style: "cancel" },
      { text: "English", onPress: () => pickSource("en-IN") },
      { text: "Telugu", onPress: () => pickSource("te-IN") },
    ]);
  };

  const remove = async (s) => setRecent(await removeRecentSearch(s));
  const clearAll = async () => setRecent(await clearRecentSearches());

  // Test of voice product entry (to move to admin Add Product once it reads well).
  const voiceProducts = voiceResult ? parseVoiceProducts(voiceResult.transcript) : [];
  // Each handwritten line is parsed on its own so a line break also separates items.
  // A Telugu scan is parsed from its English translation. -> { columns, rows } | null
  const docTable = docResult ? productsFromDoc(docResult.english ?? docResult.text) : null;

  const showingSuggestions = term.length > 0;
  const rows = showingSuggestions ? suggestions : recent;

  const renderRow = ({ item }) => (
    <TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => submit(item)}>
      <Icon
        name={showingSuggestions ? "search-outline" : "time-outline"}
        size={20}
        color="#8A8A8A"
      />
      <Text style={styles.rowText} numberOfLines={1}>
        {item}
      </Text>
      {showingSuggestions ? (
        <TouchableOpacity hitSlop={10} onPress={() => setQuery(item)}>
          <Icon name="arrow-up-outline" size={18} color="#8A8A8A" style={styles.fillIcon} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity hitSlop={10} onPress={() => remove(item)}>
          <Icon name="close" size={18} color="#8A8A8A" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.back}>
          <Icon name="arrow-back" size={24} color="#1A1A1A" />
        </TouchableOpacity>
        <View style={styles.searchBar}>
          <Icon name="search-outline" size={20} color={ECOM.accent} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => submit()}
            autoFocus
            returnKeyType="search"
            placeholder="Search for products"
            placeholderTextColor="#7A7A7A"
            style={styles.input}
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
              <Icon name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          ) : null}
          {/* Sarvam image scan button hidden for the release (2026-11-07), see the import note.
          <TouchableOpacity onPress={startScan} hitSlop={8} style={styles.mic}>
            {docBusy ? (
              <ActivityIndicator size="small" color={ECOM.accent} />
            ) : (
              <Icon name="document-text-outline" size={22} color={ECOM.accent} />
            )}
          </TouchableOpacity>
          */}
          {/* Sarvam mic button still hidden (2026-10-29), see the import note above.
          <TouchableOpacity onPress={toggleVoice} hitSlop={8} style={styles.mic}>
            {voice === "busy" ? (
              <ActivityIndicator size="small" color={ECOM.accent} />
            ) : (
              <Icon
                name={voice === "recording" ? "stop-circle" : "mic-outline"}
                size={22}
                color={voice === "recording" ? "#D93025" : ECOM.accent}
              />
            )}
          </TouchableOpacity>
          */}
        </View>
      </View>

      {voice !== "idle" ? (
        <View style={styles.voiceBanner}>
          <Icon
            name={voice === "recording" ? "mic" : "hourglass-outline"}
            size={18}
            color={voice === "recording" ? "#D93025" : ECOM.accent}
          />
          <Text style={styles.voiceText}>
            {voice === "recording"
              ? "Listening… speak now, tap ⏹ when done"
              : "Recognising your voice…"}
          </Text>
        </View>
      ) : null}

      {docBusy ? (
        <View style={styles.voiceBanner}>
          <Icon name="scan-outline" size={18} color={ECOM.accent} />
          <Text style={styles.voiceText}>{docBusy}</Text>
        </View>
      ) : null}

      {docResult ? (
        <ScrollView style={styles.docBox} nestedScrollEnabled>
          <View style={styles.vpHeaderRow}>
            <Text style={styles.voiceResultTitle}>
              Products found ({docTable ? docTable.rows.length : 0})
              {docResult.lang === "te-IN" ? " · translated from Telugu" : ""}
            </Text>
            <TouchableOpacity onPress={() => setDocResult(null)} hitSlop={8}>
              <Icon name="close" size={18} color="#555" />
            </TouchableOpacity>
          </View>
          {docTable ? (
            // Columns come from what Sarvam found (Product / Quantity / Price / Variants ...).
            <View style={styles.vpTable}>
              <View style={[styles.vpRow, styles.vpHead]}>
                {docTable.columns.map((c, ci) => (
                  <Text key={`h-${ci}`} style={[styles.vpCell, ci === 0 && styles.vpName, styles.vpHeadText]}>
                    {c}
                  </Text>
                ))}
              </View>
              {docTable.rows.map((r, ri) => (
                <View key={`r-${ri}`} style={styles.vpRow}>
                  {docTable.columns.map((c, ci) => (
                    <Text key={`c-${ri}-${ci}`} style={[styles.vpCell, ci === 0 && styles.vpName]} selectable>
                      {r[ci] || "—"}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.vpEmpty}>
              No products recognised. A numbered list with "Quantity : / Price :" lines, a table, or
              "Potato 1kg 100" per line all work.
            </Text>
          )}
          {docResult.english != null ? (
            <>
              <Text style={[styles.voiceResultTitle, styles.vpRawTitle]}>English (Sarvam Translate)</Text>
              <Text style={styles.voiceResultBody} selectable>
                {docResult.english || "(no translation)"}
              </Text>
            </>
          ) : null}
          <Text style={[styles.voiceResultTitle, styles.vpRawTitle]}>
            Text Sarvam read{docResult.lang === "te-IN" ? " (Telugu)" : ""}
          </Text>
          <Text style={styles.voiceResultBody} selectable>
            {docResult.text || "(no text)"}
          </Text>
          <Text style={[styles.voiceResultTitle, styles.vpRawTitle]}>
            Markdown output · job {docResult.jobId} · {docResult.status}
          </Text>
          <Text style={styles.voiceResultBody} selectable>
            {docResult.markdown}
          </Text>
        </ScrollView>
      ) : null}

      {voice === "idle" && voiceResult ? (
        <TouchableOpacity style={styles.voiceResult} onPress={() => setVoiceResult(null)}>
          <Text style={styles.voiceResultTitle}>
            Products heard ({voiceProducts.length})
          </Text>
          {voiceProducts.length ? (
            <View style={styles.vpTable}>
              <View style={[styles.vpRow, styles.vpHead]}>
                <Text style={[styles.vpCell, styles.vpName, styles.vpHeadText]}>Product</Text>
                <Text style={[styles.vpCell, styles.vpHeadText]}>Qty</Text>
                <Text style={[styles.vpCell, styles.vpHeadText]}>Price</Text>
              </View>
              {voiceProducts.map((p, i) => (
                <View key={`${p.name}-${i}`} style={styles.vpRow}>
                  <Text style={[styles.vpCell, styles.vpName]}>{p.name}</Text>
                  <Text style={styles.vpCell}>{p.qty} {p.unit}</Text>
                  <Text style={styles.vpCell}>₹{p.price}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.vpEmpty}>
              No products found. Say it like: "potato 1 kg 100, onion 2 kg 80"
            </Text>
          )}
          <Text style={[styles.voiceResultTitle, styles.vpRawTitle]}>
            Sarvam response (tap to hide)
          </Text>
          <Text style={styles.voiceResultBody} selectable>
            {JSON.stringify(voiceResult, null, 2)}
          </Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        data={rows}
        keyExtractor={(item) => item}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          !showingSuggestions && recent.length > 0 ? (
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Recent searches</Text>
              <TouchableOpacity onPress={clearAll} hitSlop={8}>
                <Text style={styles.clear}>Clear all</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
        ListEmptyComponent={
          showingSuggestions ? null : (
            <Text style={styles.empty}>Your recent searches will appear here.</Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFFFFF" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EAEAEA",
  },
  back: { paddingRight: 10 },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ECOM.accent,
    backgroundColor: "#F7F7F7",
  },
  input: { flex: 1, fontSize: 15, color: "#1A1A1A", marginLeft: 8, paddingVertical: 0 },
  mic: { marginLeft: 10 },
  voiceBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFF4F3",
  },
  voiceText: { fontSize: 14, fontWeight: "600", color: "#1A1A1A" },
  voiceResult: { margin: 12, padding: 10, borderRadius: 8, backgroundColor: "#F2F6FF" },
  voiceResultTitle: { fontSize: 12, fontWeight: "700", color: "#555", marginBottom: 4 },
  voiceResultBody: { fontSize: 12, fontFamily: "monospace", color: "#1A1A1A" },
  vpTable: { borderRadius: 6, overflow: "hidden", backgroundColor: "#FFFFFF" },
  vpRow: {
    flexDirection: "row",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#EAEAEA",
  },
  vpHead: { backgroundColor: "#F7F7F7" },
  vpHeadText: { fontWeight: "700", fontSize: 12, color: "#555" },
  vpCell: { flex: 1, fontSize: 14, color: "#1A1A1A" },
  vpName: { flex: 2 },
  vpEmpty: { fontSize: 13, color: "#8A8A8A", marginBottom: 4 },
  vpRawTitle: { marginTop: 12 },
  docBox: {
    maxHeight: 420,
    margin: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#F2F6FF",
  },
  vpHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
  },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: "#1A1A1A" },
  clear: { fontSize: 13, fontWeight: "600", color: ECOM.accent },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowText: { flex: 1, fontSize: 14, color: "#1A1A1A" },
  fillIcon: { transform: [{ rotate: "-45deg" }] },
  empty: { textAlign: "center", color: "#8A8A8A", fontSize: 13, marginTop: 40 },
});
