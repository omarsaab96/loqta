import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
});

export const setToken = (token: string) => {
  api.defaults.headers.common.Authorization = `Bearer ${token}`;
};

export const persistSession = async (accessToken: string, refreshToken: string) => {
  await AsyncStorage.multiSet([["accessToken", accessToken], ["refreshToken", refreshToken]]);
  setToken(accessToken);
};
