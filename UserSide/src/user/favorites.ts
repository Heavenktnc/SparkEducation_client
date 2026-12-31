import {defineStore} from 'pinia'

export const useFavoritesStore = defineStore('favorites', {
    state: () => ({
        favorites: JSON.parse(localStorage.getItem('spark.favorites') ?? '[]') as string[],
    }),
    actions: {
        toggleFavorite(id: string) {
            this.favorites = this.favorites.includes(id)
                ? this.favorites.filter(item => item !== id)
                : [...this.favorites, id]
            localStorage.setItem('spark.favorites', JSON.stringify(this.favorites))
        },
    },
})
