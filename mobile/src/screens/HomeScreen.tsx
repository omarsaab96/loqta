import React, { useEffect, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import * as Location from "expo-location";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { styles } from "../styles";
import type { RootStackParamList } from "../../App";

export function HomeScreen() {
  const [merchants, setMerchants] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [locationLabel, setLocationLabel] = useState("Manual city/area available if location is denied");
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const load = async () => {
    const { data } = await api.get("/merchants/public", { params: { q: q || undefined } });
    setMerchants(data.data.items);
  };
  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(async ({ status }) => {
      if (status === "granted") {
        const current = await Location.getCurrentPositionAsync({});
        setLocationLabel(`Using location ${current.coords.latitude.toFixed(2)}, ${current.coords.longitude.toFixed(2)}`);
      }
    });
    load();
  }, []);
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Nearby deals</Text>
      <Text style={[styles.subtitle, { marginBottom: 12 }]}>{locationLabel}</Text>
      <View style={styles.row}>
        <TextInput style={[styles.input, { flex: 1 }]} value={q} onChangeText={setQ} placeholder="Search merchants or offers" />
        <Pressable style={[styles.button, { marginTop: 0 }]} onPress={load}><Text style={styles.buttonText}>Search</Text></Pressable>
      </View>
      <FlatList
        data={merchants}
        keyExtractor={(item) => item._id}
        ListEmptyComponent={<EmptyState label="No approved merchants found." />}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => navigation.navigate("Merchant", { merchant: item })}>
            <View style={styles.row}><Text style={{ fontSize: 18, fontWeight: "800" }}>{item.name}</Text><Text style={styles.badge}>{item.fulfillmentMethods?.join(", ")}</Text></View>
            <Text style={styles.subtitle}>{item.area ?? "Nearby"} {item.requiresBranches ? "branches available" : "delivery offers"}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
