import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";

// The app's premium "nothing here yet" state for the customer screens: a soft rose ring with a
// burgundy icon, a title, one line of help and, where there is somewhere to go, a pill button.
export default function PremiumEmpty({ icon = "file-tray-outline", title, text, cta, onPress, action, style }) {
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.ringOuter}>
        <View style={styles.ringInner}>
          <View style={styles.disc}>
            <Icon name={icon} size={34} color="#641E32" />
          </View>
        </View>
      </View>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {action ? <View style={{ marginTop: 20 }}>{action}</View> : null}
      {cta && onPress ? (
        <TouchableOpacity style={styles.btn} activeOpacity={0.85} onPress={onPress}>
          <Text style={styles.btnText}>{cta}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingHorizontal: 28, paddingTop: 44, paddingBottom: 24 },
  ringOuter: { width: 132, height: 132, borderRadius: 66, backgroundColor: "#F8ECEF", alignItems: "center", justifyContent: "center" },
  ringInner: { width: 98, height: 98, borderRadius: 49, backgroundColor: "#F1E3E7", alignItems: "center", justifyContent: "center" },
  disc: {
    width: 68, height: 68, borderRadius: 34, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center",
    shadowColor: "#641E32", shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
  title: { fontSize: 19, fontWeight: "800", color: "#2B1A1F", textAlign: "center", marginTop: 20 },
  text: { fontSize: 13.5, color: "#7D6F70", textAlign: "center", lineHeight: 20, marginTop: 6, maxWidth: 290 },
  btn: { marginTop: 20, backgroundColor: "#641E32", borderRadius: 999, paddingVertical: 12, paddingHorizontal: 30 },
  btnText: { fontSize: 14, fontWeight: "700", color: "#F4ECDF", letterSpacing: 0.3 },
});
