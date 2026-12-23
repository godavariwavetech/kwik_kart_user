import React, { useCallback, useEffect, useRef, useState } from "react";
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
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
  Image,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import { ECOM } from "../../palette";
import AiImageActions from "../../components/AiImageActions";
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

  // Shopping-list scan (OpenAI vision test, 2026-11-19): photo -> our backend -> OpenAI ->
  // product rows. English, Telugu and mixed lists are all read in one call; no language prompt.
  const [docBusy, setDocBusy] = useState(null); // progress text while a scan runs
  const [docResult, setDocResult] = useState(null); // backend /ecommerce/ai/scan-list data

  // mode: "list" (shopping-list scan) | "look" (dress photo -> description + model wearing it)
  const [lookResult, setLookResult] = useState(null);

  const runScan = async (fromCamera, mode = "list") => {
    // ~1600px JPEG keeps handwriting legible while the upload stays around 300 KB.
    const opts = { mediaType: "photo", maxWidth: 1600, maxHeight: 1600, quality: 0.8, includeBase64: true };
    if (fromCamera && Platform.OS === "android") {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
    const r = fromCamera ? await launchCamera(opts) : await launchImageLibrary(opts);
    const asset = r?.assets?.[0];
    if (r?.didCancel || !asset?.base64) {
      if (r?.errorMessage) Alert.alert("Scan", r.errorMessage);
      return;
    }
    setDocResult(null);
    setLookResult(null);
    setDocBusy(mode === "look" ? "Creating the model look… this takes about 30 seconds" : "Reading your list…");
    try {
      const mime = asset.type || "image/jpeg";
      if (mode === "look") {
        const res = await ecommerceApi.dressLook(asset.base64, mime);
        setLookResult(res.data);
      } else {
        const res = await ecommerceApi.scanShoppingList(asset.base64, mime);
        setDocResult(res.data);
      }
    } catch (e) {
      Alert.alert("Photo failed", e.response?.data?.message || e.message);
    }
    setDocBusy(null);
  };

  const startScan = () => {
    if (docBusy) return;
    Keyboard.dismiss();
    // Mode first (Android alerts take at most three buttons), then camera or gallery.
    const pickSource = (mode) =>
      Alert.alert(
        mode === "look" ? "Dress look" : "Scan shopping list",
        mode === "look"
          ? "Photo of a dress, saree or dress material."
          : "Take a photo of your list or pick one from the gallery.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Gallery", onPress: () => runScan(false, mode) },
          { text: "Camera", onPress: () => runScan(true, mode) },
        ],
      );
    Alert.alert("Search with a photo", "What is in your photo?", [
      { text: "Cancel", style: "cancel" },
      { text: "Shopping list", onPress: () => pickSource("list") },
      { text: "Dress look", onPress: () => pickSource("look") },
    ]);
  };

  const remove = async (s) => setRecent(await removeRecentSearch(s));
  const clearAll = async () => setRecent(await clearRecentSearches());

  // Test of voice product entry (to move to admin Add Product once it reads well).
  const voiceProducts = voiceResult ? parseVoiceProducts(voiceResult.transcript) : [];

  const showingSuggestions = term.length > 0;
  const rows = showingSuggestions ? suggestions : recent;

  const renderRow = ({ item }) => (
    <TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => submit(item)}>
      <Icon
        name={showingSuggestions ? "search-outline" : "time-outline"}
        size={20}
        color="#7D6F70"
      />
      <Text style={styles.rowText} numberOfLines={1}>
        {item}
      </Text>
      {showingSuggestions ? (
        <TouchableOpacity hitSlop={10} onPress={() => setQuery(item)}>
          <Icon name="arrow-up-outline" size={18} color="#7D6F70" style={styles.fillIcon} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity hitSlop={10} onPress={() => remove(item)}>
          <Icon name="close" size={18} color="#7D6F70" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.back}>
          <Icon name="arrow-back" size={24} color="#2B1A1F" />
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
            placeholderTextColor="#7D6F70"
            style={styles.input}
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
              <Icon name="close-circle" size={18} color="#7D6F70" />
            </TouchableOpacity>
          ) : null}
          {/* Shopping-list scan via OpenAI (2026-11-19 test). */}
          <TouchableOpacity onPress={startScan} hitSlop={8} style={styles.mic}>
            {docBusy ? (
              <ActivityIndicator size="small" color={ECOM.accent} />
            ) : (
              <Icon name="camera-outline" size={22} color={ECOM.accent} />
            )}
          </TouchableOpacity>
          {/* Sarvam mic button still hidden (2026-10-29), see the import note above.
          <TouchableOpacity onPress={toggleVoice} hitSlop={8} style={styles.mic}>
            {voice === "busy" ? (
              <ActivityIndicator size="small" color={ECOM.accent} />
            ) : (
              <Icon
                name={voice === "recording" ? "stop-circle" : "mic-outline"}
                size={22}
                color={voice === "recording" ? "#B3402F" : ECOM.accent}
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
            color={voice === "recording" ? "#B3402F" : ECOM.accent}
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

      {lookResult ? (
        <ScrollView style={styles.lookBox} contentContainerStyle={styles.lookContent}>
          <View style={styles.vpHeaderRow}>
            <Text style={styles.lookTitle}>{lookResult.title}</Text>
            <TouchableOpacity onPress={() => setLookResult(null)} hitSlop={8}>
              <Icon name="close" size={20} color="#7D6F70" />
            </TouchableOpacity>
          </View>
          {lookResult.image ? (
            <Image
              source={{ uri: `data:image/jpeg;base64,${lookResult.image}` }}
              style={styles.lookImage}
              resizeMode="cover"
            />
          ) : lookResult.is_clothing ? (
            <Text style={styles.vpEmpty}>{lookResult.image_error || "No model photo this time."}</Text>
          ) : (
            <Text style={styles.vpEmpty}>That doesn't look like clothing. Try a photo of a dress.</Text>
          )}
          {lookResult.image ? <Text style={styles.lookAiNote}>AI-generated preview</Text> : null}
          {lookResult.image ? (
            <AiImageActions base64={lookResult.image} prefix="kwikkart-look" color={ECOM.accent} />
          ) : null}
          <View style={styles.lookChips}>
            {[lookResult.primary_color, ...(lookResult.other_colors || [])].filter(Boolean).map((c) => (
              <View key={c} style={styles.lookChip}>
                <Text style={styles.lookChipText}>{c}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.lookBody}>{lookResult.description}</Text>
          {[
            ["Type", lookResult.garment_type],
            ["Wear as", lookResult.worn_as],
            ["Fabric", lookResult.fabric],
            ["Work", lookResult.work],
            ["Occasion", lookResult.occasion],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <Text key={k} style={styles.lookRow}>
                <Text style={styles.lookRowKey}>{k}: </Text>
                {v}
              </Text>
            ))}
          {lookResult.search_query ? (
            <TouchableOpacity style={styles.lookBtn} onPress={() => submit(lookResult.search_query)}>
              <Icon name="search" size={16} color="#FFFFFF" />
              <Text style={styles.lookBtnText}>Find similar: {lookResult.search_query}</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      ) : null}

      {docResult ? (
        <ScrollView style={styles.docBox} nestedScrollEnabled>
          <View style={styles.vpHeaderRow}>
            <Text style={styles.voiceResultTitle}>
              Products found ({docResult.items.length})
              {docResult.language ? ` · ${docResult.language}` : ""}
            </Text>
            <TouchableOpacity onPress={() => setDocResult(null)} hitSlop={8}>
              <Icon name="close" size={18} color="#7D6F70" />
            </TouchableOpacity>
          </View>
          {docResult.items.length ? (
            // Tap a row to search the store for that product.
            <View style={styles.vpTable}>
              <View style={[styles.vpRow, styles.vpHead]}>
                <Text style={[styles.vpCell, styles.vpName, styles.vpHeadText]}>Product</Text>
                <Text style={[styles.vpCell, styles.vpHeadText]}>Qty</Text>
                <Text style={[styles.vpCell, styles.vpHeadText]}>Written</Text>
              </View>
              {docResult.items.map((it, i) => (
                <TouchableOpacity
                  key={`${it.name}-${i}`}
                  style={styles.vpRow}
                  activeOpacity={0.7}
                  onPress={() => submit(it.name)}
                >
                  <Text style={[styles.vpCell, styles.vpName, styles.vpLink]}>
                    {it.name}
                    {it.note ? ` (${it.note})` : ""}
                  </Text>
                  <Text style={styles.vpCell}>
                    {it.qty != null ? `${it.qty} ${it.unit || ""}`.trim() : "—"}
                  </Text>
                  <Text style={styles.vpCell}>{it.original || "—"}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text style={styles.vpEmpty}>
              {docResult.is_shopping_list
                ? "No products recognised. Try a clearer, closer photo."
                : "That doesn't look like a shopping list."}
            </Text>
          )}
          <Text style={[styles.voiceResultTitle, styles.vpRawTitle]}>Text read</Text>
          <Text style={styles.voiceResultBody} selectable>
            {docResult.raw_text || "(no text)"}
          </Text>
          <Text style={[styles.voiceResultTitle, styles.vpRawTitle]}>
            {docResult.model} · {(docResult.ms / 1000).toFixed(1)}s · {docResult.tokens.input}+
            {docResult.tokens.output} tokens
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
        // The dress look fills the screen; recent searches come back when it's closed.
        style={lookResult ? styles.hidden : null}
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
            <PremiumEmpty icon="search-outline" title="Search products" text="Your recent searches will appear here." />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F4ECDF" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EADFD0",
  },
  back: { paddingRight: 10 },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ECOM.accent,
    backgroundColor: "#EEE4D6",
  },
  input: { flex: 1, fontSize: 15, color: "#2B1A1F", marginLeft: 8, paddingVertical: 0 },
  mic: { marginLeft: 10 },
  voiceBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#F8E9E6",
  },
  voiceText: { fontSize: 14, fontWeight: "600", color: "#2B1A1F" },
  voiceResult: { margin: 12, padding: 10, borderRadius: 8, backgroundColor: "#F1E3E7" },
  voiceResultTitle: { fontSize: 12, fontWeight: "700", color: "#7D6F70", marginBottom: 4 },
  voiceResultBody: { fontSize: 12, fontFamily: "monospace", color: "#2B1A1F" },
  vpTable: { borderRadius: 6, overflow: "hidden", backgroundColor: "#FFFFFF" },
  vpRow: {
    flexDirection: "row",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#EADFD0",
  },
  vpHead: { backgroundColor: "#EEE4D6" },
  vpHeadText: { fontWeight: "700", fontSize: 12, color: "#7D6F70" },
  vpCell: { flex: 1, fontSize: 14, color: "#2B1A1F" },
  vpName: { flex: 2 },
  vpLink: { color: ECOM.accent, fontWeight: "600" },
  hidden: { display: "none" },
  lookBox: { flex: 1 },
  lookContent: { padding: 16, paddingBottom: 32 },
  lookTitle: { flex: 1, fontSize: 17, fontWeight: "700", color: "#2B1A1F", marginRight: 12 },
  lookImage: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: 14,
    marginTop: 12,
    backgroundColor: "#EEE4D6",
  },
  lookAiNote: { fontSize: 11, color: "#7D6F70", marginTop: 4, textAlign: "right" },
  lookChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  lookChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: "#F1E3E7",
  },
  lookChipText: { fontSize: 12, fontWeight: "600", color: "#2B1A1F" },
  lookBody: { fontSize: 14, lineHeight: 20, color: "#2B1A1F", marginTop: 12 },
  lookRow: { fontSize: 13, lineHeight: 19, color: "#2B1A1F", marginTop: 6 },
  lookRowKey: { fontWeight: "700" },
  lookBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: ECOM.accent,
  },
  lookBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  vpEmpty: { fontSize: 13, color: "#7D6F70", marginBottom: 4 },
  vpRawTitle: { marginTop: 12 },
  docBox: {
    maxHeight: 420,
    margin: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#F1E3E7",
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
  sectionTitle: { fontSize: 14, fontWeight: "700", color: "#2B1A1F" },
  clear: { fontSize: 13, fontWeight: "600", color: ECOM.accent },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowText: { flex: 1, fontSize: 14, color: "#2B1A1F" },
  fillIcon: { transform: [{ rotate: "-45deg" }] },
  empty: { textAlign: "center", color: "#7D6F70", fontSize: 13, marginTop: 40 },
});
