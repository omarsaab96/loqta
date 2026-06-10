import React, { useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";
import { api, persistSession } from "../api";
import { styles } from "../styles";
import { Pressable } from "react-native";

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("customer@loqta.local");
  const [password, setPassword] = useState("ChangeMe123!");
  const submit = async () => {
    try {
      const { data } = await api.post("/auth/login", { email, password });
      await persistSession(data.data.accessToken, data.data.refreshToken);
      onSignedIn();
    } catch {
      Alert.alert("Login failed", "Check your email and password.");
    }
  };
  return (
    <View style={[styles.screen, { justifyContent: "center" }]}>
      <Text style={styles.title}>Loqta</Text>
      <Text style={[styles.subtitle, { marginBottom: 20 }]}>Nearby deals from trusted merchants.</Text>
      <TextInput style={styles.input} autoCapitalize="none" value={email} onChangeText={setEmail} placeholder="Email" />
      <TextInput style={styles.input} secureTextEntry value={password} onChangeText={setPassword} placeholder="Password" />
      <Pressable style={styles.button} onPress={submit}><Text style={styles.buttonText}>Login</Text></Pressable>
    </View>
  );
}
