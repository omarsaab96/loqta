import React, { useEffect, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { styles } from "../styles";

export function ProfileScreen() {
  const [user, setUser] = useState<any>(null);
  const [address, setAddress] = useState({ title: "Home", city: "", area: "", street: "" });
  useEffect(() => { api.get("/auth/me").then(({ data }) => setUser(data.data)); }, []);
  const saveAddress = async () => {
    await api.post("/addresses", address);
    Alert.alert("Saved", "Address added.");
  };
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Profile</Text>
      <View style={styles.card}><Text style={{ fontWeight: "800" }}>{user?.name}</Text><Text style={styles.subtitle}>{user?.email}</Text></View>
      <Text style={{ fontWeight: "800", marginBottom: 8 }}>Add address</Text>
      <TextInput style={styles.input} value={address.city} onChangeText={(city) => setAddress({ ...address, city })} placeholder="City" />
      <TextInput style={styles.input} value={address.area} onChangeText={(area) => setAddress({ ...address, area })} placeholder="Area" />
      <TextInput style={styles.input} value={address.street} onChangeText={(street) => setAddress({ ...address, street })} placeholder="Street" />
      <Pressable style={styles.button} onPress={saveAddress}><Text style={styles.buttonText}>Save address</Text></Pressable>
    </View>
  );
}
