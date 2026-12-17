const picker = document.getElementById('picker')
const player = document.getElementById('player')
const 

let currentVideoUrl = null;

picker.addEventListener( 'change', (event) => {
    const file = event.target.files[0]
    if (!file) return

    // Free up memory from any previous video
    if (currentVideoUrl) {
        url.revokeOjectURL(currentVideoURL);
    }

    // creating local URL
    currentVideoUrl = URL.createObjectURL(file);
    player.src = currentVideoUrl;
    player.play();
});
