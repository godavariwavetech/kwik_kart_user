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
} from "react-native";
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

  const remove = async (s) => setRecent(await removeRecentSearch(s));
  const clearAll = async () => setRecent(await clearRecentSearches());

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
        </View>
      </View>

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
