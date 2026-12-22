const key = 'spark.admin.accessToken'
export const getToken = () => sessionStorage.getItem(key)
export const setToken = (token: string) => sessionStorage.setItem(key, token)
export const clearToken = () => sessionStorage.removeItem(key)
