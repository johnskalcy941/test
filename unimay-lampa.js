
(function () {
    'use strict';

    if (window.lampa_unimay_client_ready) return;
    window.lampa_unimay_client_ready = true;

    var API = 'https://api.unimay.media/v1';

    function notify(message, isError) {
        if (window.Lampa && Lampa.Noty) {
            Lampa.Noty.show(message, isError ? { style: 'error', time: 6000 } : { time: 3500 });
        }
    }

    function request(url, onSuccess) {
        var net = new Lampa.Reguest();
        net.timeout(15000);

        net.get(url, function (data) {
            try {
                onSuccess(data);
            } catch (e) {
                console.error('[Unimay]', e);
                notify('Unimay: помилка обробки відповіді', true);
            }
        }, function (xhr, exception) {
            var message = net.errorDecode ? net.errorDecode(xhr, exception) : 'Помилка мережі / CORS';
            console.error('[Unimay] API error:', message, url);
            notify('Unimay: ' + message, true);
        });
    }

    function clean(value) {
        return String(value || '').trim();
    }

    function getCardTitle(card) {
        return clean(card.title || card.name || card.original_title || card.original_name);
    }

    function search(title) {
        var url = API + '/release/search?projection=default&page=0&page_size=20&title=' + encodeURIComponent(title);

        notify('Unimay: шукаю «' + title + '»…');

        request(url, function (data) {
            var items = data && (data.content || data.results || data);

            if (!Array.isArray(items) || !items.length) {
                notify('Unimay: нічого не знайдено');
                return;
            }

            var options = items.map(function (item) {
                var names = item.names || {};
                var titleText = clean(names.ukr || item.name || names.romaji || names.eng || item.code || 'Без назви');
                var meta = [item.year, item.type, item.season].filter(Boolean).join(' · ');

                return {
                    title: titleText,
                    subtitle: meta || clean(item.description),
                    item: item
                };
            });

            Lampa.Select.show({
                title: 'Unimay — результати пошуку',
                items: options,
                onSelect: function (selected) {
                    Lampa.Select.close();
                    loadRelease(selected.item);
                },
                onBack: function () {
                    Lampa.Controller.toggle('content');
                }
            });
        });
    }

    function loadRelease(item) {
        if (!item || !item.code) {
            notify('Unimay: у результаті немає коду релізу', true);
            return;
        }

        var url = API + '/release?code=' + encodeURIComponent(item.code);

        request(url, function (release) {
            var episodes = Array.isArray(release.playlist) ? release.playlist : [];

            if (!episodes.length) {
                notify('Unimay: у релізі немає доступних епізодів');
                return;
            }

            var releaseTitle = clean((release.names && release.names.ukr) || item.name || item.code);

            var options = episodes.map(function (episode, index) {
                var number = episode.number || (index + 1);

                return {
                    title: clean(episode.title) || ('Епізод ' + number),
                    subtitle: 'Епізод ' + number,
                    episode: episode
                };
            });

            Lampa.Select.show({
                title: releaseTitle + ' — епізоди',
                items: options,
                onSelect: function (selected) {
                    Lampa.Select.close();
                    playEpisode(selected.episode, releaseTitle);
                },
                onBack: function () {
                    Lampa.Controller.toggle('content');
                }
            });
        });
    }

    function playEpisode(episode, releaseTitle) {
        var url = clean(episode.fhd || episode.hd || episode.sd || episode.playlist);

        if (!url) {
            notify('Unimay: для цього епізоду немає прямого HLS-посилання', true);
            return;
        }

        if (!Lampa.Player || typeof Lampa.Player.play !== 'function') {
            notify('Unimay: у цій версії Lampa недоступний Player.play', true);
            return;
        }

        Lampa.Player.play({
            url: url,
            title: releaseTitle + ' — ' + (clean(episode.title) || ('епізод ' + episode.number)),
            quality: 'auto'
        });
    }

    function init() {
        if (!Lampa || !Lampa.Manifest || !Lampa.Select || !Lampa.Reguest) {
            console.error('[Unimay] Несумісна версія Lampa: відсутні потрібні API');
            return;
        }

        Lampa.Manifest.plugins = {
            type: 'video',

            onContextMenu: function (card) {
                var title = getCardTitle(card);
                if (!title) return;
                return { title: 'Знайти в Unimay UA' };
            },

            onContextLauch: function (card) {
                var title = getCardTitle(card);
                if (title) search(title);
                else notify('Unimay: не вдалося визначити назву', true);
            }
        };

        console.log('[Unimay] Клієнтський плагін завантажено');
    }

    if (window.appready) {
        init();
    } else {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') init();
        });
    }
})();
